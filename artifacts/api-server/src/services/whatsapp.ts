import { makeWASocket, DisconnectReason, useMultiFileAuthState, type WASocket } from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import { logger } from "../lib/logger.js";
import { loadSettings } from "./settings.js";
import { loadCatalog, loadUsers, saveUsers, guessOperator } from "./catalog.js";
import { apiGet, apiOrder, doLogin, doVerifyOtp, getValidators, detectOperator } from "./isipulsa.js";
import path from "path";
import { fileURLToPath } from "url";
import qrcode from "qrcode";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, "../../database/wa_auth");

type BotState = {
  connected: boolean;
  state: string;
  qrDataUrl: string | null;
  phone: string | null;
  name: string | null;
  startedAt: number | null;
};

const botState: BotState = {
  connected: false,
  state: "close",
  qrDataUrl: null,
  phone: null,
  name: null,
  startedAt: null,
};

// Session state for multi-step interactions
const userState: Record<string, { status: string; step: string; [key: string]: unknown }> = {};

let sock: WASocket | null = null;

const rp = (n: number) => `Rp ${Number(n).toLocaleString("id-ID")}`;

function getAuth(senderJid: string): { username: string; token: string } {
  const settings = loadSettings();
  const users = loadUsers();
  const jidKey = senderJid.split("@")[0].split(":")[0];
  for (const [k, v] of Object.entries(users)) {
    if (k === jidKey || k === senderJid) return { username: v.username, token: v.token };
  }
  return { username: settings.isipulsaUsername || "", token: settings.isipulsaToken || "" };
}

function isOwner(senderJid: string): boolean {
  const settings = loadSettings();
  if (!settings.ownerNumber) return false;
  const ownerNum = settings.ownerNumber.replace(/\D/g, "");
  const senderNum = senderJid.split("@")[0].split(":")[0].replace(/\D/g, "");
  return senderNum === ownerNum || senderNum === ownerNum.replace(/^62/, "0");
}

async function handleSession(
  conn: WASocket,
  sender: string,
  text: string,
  msg: unknown
): Promise<void> {
  const session = userState[sender];
  if (!session || session.status !== "pulsa") return;

  const reply = (txt: string) =>
    conn.sendMessage(sender, { text: txt }, { quoted: msg as never });
  const step = session.step;

  if (step === "loginpulsa_user") {
    const t = text.trim();
    if (["batal", "cancel"].includes(t.toLowerCase())) {
      delete userState[sender];
      return void reply("❎ Login dibatalkan.");
    }
    if (!t) return void reply("⚠️ Username tidak boleh kosong. Coba lagi:");
    session.lpUser = t;
    session.step = "loginpulsa_pass";
    return void reply(`👤 Username: *${t}*\n\n🔐 Masukkan *password* akun isipulsa:\n_Ketik batal untuk membatalkan_`);
  }

  if (step === "loginpulsa_pass") {
    const t = text.trim();
    if (["batal", "cancel"].includes(t.toLowerCase())) {
      delete userState[sender];
      return void reply("❎ Login dibatalkan.");
    }
    await reply("⏳ Mencoba login ke isipulsa...");
    try {
      const result = await doLogin(session.lpUser as string, t);
      if ("needsOtp" in result && result.needsOtp) {
        // OTP required — move to OTP step
        session.step = "loginpulsa_otp";
        session.lpPass = t;
        return void reply(
          `📧 *OTP Diperlukan*\n\n` +
          `Kode OTP telah dikirim ke: *${result.otpSentTo}*\n\n` +
          `Masukkan kode OTP yang kamu terima:\n_Ketik batal untuk membatalkan_`
        );
      }
      delete userState[sender];
      if (!result.success) return void reply(`❌ *Login Gagal*\n${result.message}`);
      const users = loadUsers();
      const jidKey = sender.split("@")[0].split(":")[0];
      users[jidKey] = { username: result.username, token: result.token, loginAt: new Date().toISOString() };
      saveUsers(users);
      return void reply(
        `✅ *Login Berhasil!*\n\n` +
        `👤 Username: *${result.username}*\n` +
        `🔑 Token tersimpan\n\n` +
        `• *.saldoku* — cek saldo\n• *.beli <nomor> <kode>* — beli paket\n• *.listpaket* — lihat paket`
      );
    } catch (e: unknown) {
      delete userState[sender];
      return void reply(`❌ Error: ${(e as Error).message}`);
    }
  }

  if (step === "loginpulsa_otp") {
    const t = text.trim();
    if (["batal", "cancel"].includes(t.toLowerCase())) {
      delete userState[sender];
      return void reply("❎ Login dibatalkan.");
    }
    if (!/^\d{4,8}$/.test(t)) return void reply("⚠️ OTP harus berupa angka (4-8 digit). Coba lagi atau ketik *batal*:");
    delete userState[sender];
    await reply("⏳ Memverifikasi OTP...");
    try {
      const result = await doVerifyOtp(session.lpUser as string, session.lpPass as string, t);
      if (!result.success) return void reply(`❌ *OTP Gagal*\n${result.message}`);
      const users = loadUsers();
      const jidKey = sender.split("@")[0].split(":")[0];
      users[jidKey] = { username: result.username, token: result.token, loginAt: new Date().toISOString() };
      saveUsers(users);
      return void reply(
        `✅ *Login Berhasil!*\n\n` +
        `👤 Username: *${result.username}*\n` +
        `🔑 Token tersimpan\n\n` +
        `• *.saldoku* — cek saldo\n• *.beli <nomor> <kode>* — beli paket\n• *.listpaket* — lihat paket`
      );
    } catch (e: unknown) {
      return void reply(`❌ Error: ${(e as Error).message}`);
    }
  }

  if (step === "beli_konfirm") {
    const t = text.trim().toLowerCase();
    if (["tidak", "batal", "cancel", "no", "n"].includes(t)) {
      delete userState[sender];
      return void reply("❎ Transaksi dibatalkan.");
    }
    if (!["ya", "iya", "y"].includes(t)) {
      return void reply("Ketik *ya* untuk lanjut atau *batal* untuk membatalkan.");
    }
    delete userState[sender];
    await reply("⏳ Memproses transaksi...");
    try {
      const res = await apiOrder(
        { voucher_id: session.voucherId as string, phone: session.nomor as string, payment: "balance" },
        session.auth as { username: string; token: string }
      ) as { status: boolean; id?: string; message?: string };
      const catalog = loadCatalog();
      const paket = catalog[session.kode as string] || {};
      if (res.status) {
        return void reply(
          `✅ *Transaksi Berhasil!*\n\n📞 Nomor: *${session.nomor}*\n📦 Paket: *${paket.nama || session.kode}*\n💵 Harga: *${rp(paket.harga || 0)}*\n🆔 ID: ${res.id || "-"}\n\nTerima kasih! 🙏`
        );
      }
      return void reply(`❌ *Gagal*\n${res.message || "Coba lagi nanti."}`);
    } catch (e: unknown) {
      return void reply(`❌ Error: ${(e as Error).message}`);
    }
  }

  if (step === "importpaket_paste") {
    const t = text.trim();
    if (["batal", "cancel"].includes(t.toLowerCase())) {
      delete userState[sender];
      return void reply("❎ Import dibatalkan.");
    }
    let items: Record<string, unknown>[] = [];
    try {
      const parsed = JSON.parse(t) as unknown;
      if (Array.isArray(parsed)) items = parsed as Record<string, unknown>[];
      else if (typeof parsed === "object" && parsed !== null) {
        const p = parsed as Record<string, unknown>;
        if (Array.isArray(p.results)) items = p.results as Record<string, unknown>[];
        else if (Array.isArray(p.vouchers)) items = p.vouchers as Record<string, unknown>[];
        else if (p.vouchers && Array.isArray((p.vouchers as Record<string, unknown>).results)) items = (p.vouchers as Record<string, unknown>).results as Record<string, unknown>[];
        else if (Array.isArray(p.data)) items = p.data as Record<string, unknown>[];
        else {
          const val = Object.values(p).find((v) => Array.isArray(v));
          if (val) items = val as Record<string, unknown>[];
        }
      }
    } catch {
      return void reply("❌ JSON tidak valid. Paste ulang atau ketik *batal*.");
    }
    if (!items.length) return void reply("⚠️ Tidak ada item ditemukan. Ketik *batal*.");

    const catalog = loadCatalog();
    let added = 0, skipped = 0;
    const lines: string[] = [];
    for (const item of items) {
      const vid = String(item.id || item.voucher_id || "").trim();
      const nama = String(item.name || item.voucher_name || item.title || "").trim();
      if (!vid || !nama) { skipped++; continue; }
      let kode = nama.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, "_").slice(0, 12).replace(/_+$/, "");
      let finalKode = kode;
      let i = 2;
      while (catalog[finalKode]) finalKode = `${kode}${i++}`;
      const harga = parseInt(String(item.price || item.harga || 0)) || 0;
      catalog[finalKode] = { voucherId: vid, harga, nama, operator: guessOperator(nama), createdAt: new Date().toISOString() };
      lines.push(`✅ \`${finalKode}\` — ${nama}`);
      added++;
    }
    const { saveCatalog } = await import("./catalog.js");
    saveCatalog(catalog);
    delete userState[sender];
    const preview = lines.slice(0, 20).join("\n");
    const more = lines.length > 20 ? `\n_...dan ${lines.length - 20} paket lainnya_` : "";
    return void reply(`🎉 *Import Selesai!*\n\n📦 Berhasil: *${added}* paket\n${skipped ? `⚠️ Skip: ${skipped}\n` : ""}\n${preview}${more}`);
  }

  if (step === "addpaket_kode") {
    const kode = text.trim().toLowerCase().replace(/\s+/g, "_");
    if (!kode) return void reply("⚠️ Kode tidak boleh kosong.");
    const catalog = loadCatalog();
    if (catalog[kode]) return void reply(`⚠️ Kode *${kode}* sudah ada.`);
    session.kode = kode;
    session.step = "addpaket_vid";
    return void reply(`✅ Kode: *${kode}*\n\n🎫 Masukkan *Voucher ID* dari isipulsa:\n_(contoh: 8021)_`);
  }

  if (step === "addpaket_vid") {
    const vid = text.trim();
    if (isNaN(parseInt(vid))) return void reply("⚠️ Voucher ID harus berupa angka.");
    session.voucherId = vid;
    session.step = "addpaket_harga";
    return void reply(`✅ Voucher ID: *${vid}*\n\n💰 Masukkan *harga jual* (contoh: 75000):`);
  }

  if (step === "addpaket_harga") {
    const harga = parseInt(text.trim().replace(/\./g, "").replace(/,/g, ""));
    if (isNaN(harga) || harga <= 0) return void reply("⚠️ Harga tidak valid.");
    session.harga = harga;
    session.step = "addpaket_nama";
    return void reply(`✅ Harga: *${rp(harga)}*\n\n📦 Masukkan *nama paket*:\n_(contoh: XL Flex M+ 14GB 28hr)_`);
  }

  if (step === "addpaket_nama") {
    const nama = text.trim();
    if (!nama) return void reply("⚠️ Nama tidak boleh kosong.");
    const operator = guessOperator(nama);
    const catalog = loadCatalog();
    const { saveCatalog } = await import("./catalog.js");
    catalog[session.kode as string] = { voucherId: session.voucherId as string, harga: session.harga as number, nama, operator, createdAt: new Date().toISOString() };
    saveCatalog(catalog);
    delete userState[sender];
    return void reply(
      `✅ *Paket berhasil ditambahkan!*\n\n🔑 Kode: \`${session.kode}\`\n📦 Nama: ${nama}\n📡 Operator: ${operator}\n💵 Harga: *${rp(session.harga as number)}*\n🎫 Voucher ID: ${session.voucherId}\n\n_Customer: .beli <nomor> ${session.kode}_`
    );
  }
}

async function handleCommand(conn: WASocket, sender: string, text: string, msg: unknown): Promise<void> {
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  const reply = (txt: string) =>
    conn.sendMessage(sender, { text: txt }, { quoted: msg as never });

  const msgObj = msg as { key?: { participant?: string } };
  const senderJid = msgObj.key?.participant || sender;
  const owner = isOwner(senderJid);
  const auth = getAuth(senderJid);
  const hasAuth = !!(auth.username && auth.token);

  if (cmd === ".loginpulsa") {
    userState[sender] = { status: "pulsa", step: "loginpulsa_user" };
    return void reply("🔐 *Login Akun isipulsa*\n\nMasukkan *username* akun isipulsa:\n_Ketik batal untuk membatalkan_");
  }

  if (cmd === ".logoutpulsa") {
    const users = loadUsers();
    const jidKey = senderJid.split("@")[0].split(":")[0];
    if (!users[jidKey]) return void reply("⚠️ Kamu belum login. Gunakan *.loginpulsa* dulu.");
    const uname = users[jidKey].username;
    delete users[jidKey];
    saveUsers(users);
    return void reply(`✅ Token akun *${uname}* berhasil dihapus.`);
  }

  if (cmd === ".saldo") {
    if (!owner) return void reply("⛔ Perintah ini khusus owner. Gunakan *.saldoku*.");
    const settings = loadSettings();
    const ownerAuth = { username: settings.isipulsaUsername || "", token: settings.isipulsaToken || "" };
    if (!ownerAuth.username || !ownerAuth.token) return void reply("⚠️ Kredensial isipulsa belum diisi di dashboard.");
    try {
      const res = await apiGet({ "requests[0]": "balance" }, ownerAuth) as { success: boolean; message?: string; balance?: { results?: { balance_str?: string; balance?: number } } };
      if (!res.success) return void reply(`❌ ${res.message || "Gagal ambil saldo"}`);
      const b = res.balance?.results;
      return void reply(`💰 *Saldo isipulsa (Bot)*\n\n👤 ${ownerAuth.username}\n💵 *${b?.balance_str || rp(b?.balance || 0)}*`);
    } catch (e: unknown) { return void reply(`❌ ${(e as Error).message}`); }
  }

  if (cmd === ".saldoku") {
    if (!hasAuth) return void reply("⚠️ Kamu belum login. Gunakan *.loginpulsa* dulu.");
    try {
      const res = await apiGet({ "requests[0]": "balance" }, auth) as { success: boolean; message?: string; balance?: { results?: { balance_str?: string; balance?: number } } };
      if (!res.success) return void reply(`❌ ${res.message || "Gagal ambil saldo"}`);
      const b = res.balance?.results;
      return void reply(`💰 *Saldo isipulsa Kamu*\n\n👤 ${auth.username}\n💵 *${b?.balance_str || rp(b?.balance || 0)}*`);
    } catch (e: unknown) { return void reply(`❌ ${(e as Error).message}`); }
  }

  if (cmd === ".trx") {
    if (!owner) return void reply("⛔ Perintah ini khusus owner.");
    const limit = Math.min(parseInt(args[0]) || 5, 20);
    const settings = loadSettings();
    const ownerAuth = { username: settings.isipulsaUsername || "", token: settings.isipulsaToken || "" };
    try {
      const res = await apiGet({ "requests[1]": "transactions", "requests[1][limit]": String(limit) }, ownerAuth) as {
        success: boolean; message?: string;
        transactions?: { results?: { total?: number; results?: Array<{ is_success: boolean; is_in_process: boolean; is_refund: boolean; voucher?: { name?: string; id?: string }; phone?: string; price_str?: string; date?: string }> } }
      };
      if (!res.success) return void reply(`❌ ${res.message || "Gagal"}`);
      const { total, results } = res.transactions?.results || {};
      if (!results?.length) return void reply("📭 Belum ada transaksi.");
      let teks = `🧾 *${Math.min(limit, results.length)} Transaksi Terakhir (Total: ${total})*\n\n`;
      for (const t of results.slice(0, limit)) {
        const icon = t.is_success ? "✅" : t.is_in_process ? "⏳" : t.is_refund ? "↩️" : "❌";
        teks += `${icon} *${t.voucher?.name || "-"}*\n   📞 ${t.phone}  💵 ${t.price_str}\n   🎫 Voucher ID: \`${t.voucher?.id || "-"}\`\n   📅 ${t.date}\n\n`;
      }
      teks += `_Voucher ID bisa dipakai saat .addpaket_`;
      return void reply(teks.trim());
    } catch (e: unknown) { return void reply(`❌ ${(e as Error).message}`); }
  }

  if (cmd === ".addpaket") {
    if (!owner) return void reply("⛔ Perintah ini khusus owner.");
    userState[sender] = { status: "pulsa", step: "addpaket_kode" };
    return void reply("📦 *Tambah Paket Baru*\n\nMasukkan *kode unik* paket:\n_(huruf kecil, tanpa spasi, contoh: xl_14gb)_\n\n_Ketik batal untuk membatalkan_");
  }

  if (cmd === ".importpaket") {
    if (!owner) return void reply("⛔ Perintah ini khusus owner.");
    userState[sender] = { status: "pulsa", step: "importpaket_paste" };
    return void reply("📥 *Import Paket dari JSON isipulsa*\n\nPaste JSON dari PCAPdroid / isipulsa app:\n\n_Ketik batal untuk membatalkan_");
  }

  if (cmd === ".delpaket") {
    if (!owner) return void reply("⛔ Perintah ini khusus owner.");
    const kode = args[0]?.toLowerCase();
    if (!kode) return void reply("⚠️ Format: .delpaket <kode>");
    const catalog = loadCatalog();
    if (!catalog[kode]) return void reply(`❌ Paket *${kode}* tidak ditemukan.`);
    const nama = catalog[kode].nama;
    const { saveCatalog } = await import("./catalog.js");
    delete catalog[kode];
    saveCatalog(catalog);
    return void reply(`✅ Paket *${nama}* (\`${kode}\`) berhasil dihapus.`);
  }

  if (cmd === ".editpaket") {
    if (!owner) return void reply("⛔ Perintah ini khusus owner.");
    const kode = args[0]?.toLowerCase();
    const field = args[1]?.toLowerCase();
    const value = args[2];
    if (!kode || !field || !value) return void reply("⚠️ Format: .editpaket <kode> harga <baru>");
    const catalog = loadCatalog();
    if (!catalog[kode]) return void reply(`❌ Paket *${kode}* tidak ditemukan.`);
    if (field === "harga") {
      const harga = parseInt(value.replace(/\./g, ""));
      if (isNaN(harga) || harga <= 0) return void reply("⚠️ Harga tidak valid.");
      catalog[kode].harga = harga;
      const { saveCatalog } = await import("./catalog.js");
      saveCatalog(catalog);
      return void reply(`✅ Harga paket *${catalog[kode].nama}* diupdate ke *${rp(harga)}*`);
    }
    return void reply("⚠️ Field yang bisa diedit: harga");
  }

  if (cmd === ".listpaket") {
    const catalog = loadCatalog();
    const filterOp = args[0]?.toLowerCase();
    const entries = Object.entries(catalog).filter(([, v]) => !filterOp || v.operator.toLowerCase().includes(filterOp));
    if (!entries.length) return void reply("📭 Tidak ada paket" + (filterOp ? ` untuk operator ${filterOp}` : "") + ".");
    const grouped: Record<string, string[]> = {};
    for (const [kode, v] of entries) {
      if (!grouped[v.operator]) grouped[v.operator] = [];
      grouped[v.operator].push(`  \`${kode}\` — ${v.nama} — *${rp(v.harga)}*`);
    }
    let teks = "📦 *Daftar Paket*\n";
    for (const [op, lines] of Object.entries(grouped)) {
      teks += `\n*${op}*\n${lines.join("\n")}`;
    }
    teks += "\n\n_Pesan: .beli <nomor> <kode>_";
    return void reply(teks);
  }

  if (cmd === ".cekop") {
    const nomor = args[0];
    if (!nomor) return void reply("⚠️ Format: .cekop <nomor>");
    try {
      const validators = await getValidators();
      const op = detectOperator(nomor, validators);
      return void reply(op ? `📡 Nomor *${nomor}* terdeteksi sebagai: *${op}*` : `❓ Operator tidak dikenal untuk nomor *${nomor}*`);
    } catch (e: unknown) { return void reply(`❌ ${(e as Error).message}`); }
  }

  if (cmd === ".beli") {
    const nomor = args[0];
    const kode = args[1]?.toLowerCase();
    if (!nomor || !kode) return void reply("⚠️ Format: .beli <nomor> <kode>");
    if (!hasAuth) return void reply("⚠️ Kamu belum login. Gunakan *.loginpulsa* dulu atau hubungi owner.");
    const catalog = loadCatalog();
    const paket = catalog[kode];
    if (!paket) return void reply(`❌ Paket *${kode}* tidak ditemukan. Lihat *.listpaket*`);
    userState[sender] = { status: "pulsa", step: "beli_konfirm", nomor, kode, voucherId: paket.voucherId, auth };
    return void reply(
      `🛒 *Konfirmasi Pembelian*\n\n📞 Nomor: *${nomor}*\n📦 Paket: *${paket.nama}*\n📡 Operator: ${paket.operator}\n💵 Harga: *${rp(paket.harga)}*\n\nKetik *ya* untuk lanjut atau *batal* untuk membatalkan.`
    );
  }
}

export async function startBot(): Promise<void> {
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

    sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger: logger.child({ module: "baileys" }) as unknown as Parameters<typeof makeWASocket>[0]["logger"],
    });

    botState.state = "connecting";

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        botState.state = "qr";
        try {
          botState.qrDataUrl = await qrcode.toDataURL(qr);
        } catch {
          botState.qrDataUrl = null;
        }
        botState.connected = false;
      }

      if (connection === "open") {
        botState.connected = true;
        botState.state = "open";
        botState.qrDataUrl = null;
        botState.startedAt = Date.now();
        const phoneNumber = sock?.user?.id?.split(":")[0] || null;
        botState.phone = phoneNumber;
        botState.name = sock?.user?.name || null;
        logger.info({ phone: phoneNumber }, "WhatsApp bot connected");
      }

      if (connection === "close") {
        botState.connected = false;
        botState.state = "close";
        botState.phone = null;
        botState.name = null;
        botState.startedAt = null;

        const shouldReconnect = (lastDisconnect?.error as Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
        logger.info({ shouldReconnect }, "WhatsApp connection closed");

        if (shouldReconnect) {
          setTimeout(() => startBot(), 5000);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages }) => {
      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const sender = msg.key.remoteJid!;
        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          "";

        if (!text) continue;

        try {
          // Handle session first
          if (userState[sender]?.status === "pulsa") {
            await handleSession(sock!, sender, text, msg);
            continue;
          }

          // Handle commands
          if (text.startsWith(".")) {
            await handleCommand(sock!, sender, text, msg);
          }
        } catch (e) {
          logger.error({ err: e, sender }, "Error handling message");
        }
      }
    });
  } catch (e) {
    logger.error({ err: e }, "Failed to start bot");
    botState.state = "close";
    botState.connected = false;
    setTimeout(() => startBot(), 10000);
  }
}

export function getBotState(): BotState {
  return { ...botState };
}

export async function logoutBot(): Promise<void> {
  if (sock) {
    try {
      await sock.logout();
    } catch {}
    sock = null;
  }
  botState.connected = false;
  botState.state = "close";
  botState.qrDataUrl = null;
  botState.phone = null;
  botState.name = null;
  botState.startedAt = null;
}

export async function restartBot(): Promise<void> {
  await logoutBot();
  await startBot();
}
