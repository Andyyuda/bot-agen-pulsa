import { Router } from "express";
import { loadSettings, saveSettings } from "../services/settings.js";
import { apiGet } from "../services/isipulsa.js";

const router = Router();

router.get("/settings", (_req, res) => {
  const s = loadSettings();
  res.json({
    isipulsaUsername: s.isipulsaUsername,
    isipulsaTokenMasked: s.isipulsaToken ? "••••••" + s.isipulsaToken.slice(-4) : "",
    ownerNumber: s.ownerNumber,
    botName: s.botName,
    appVersionCode: s.appVersionCode,
  });
});

router.patch("/settings", (req, res) => {
  const { isipulsaUsername, isipulsaToken, ownerNumber, botName, appVersionCode } = req.body as {
    isipulsaUsername?: string;
    isipulsaToken?: string;
    ownerNumber?: string;
    botName?: string;
    appVersionCode?: string;
  };
  const updated = saveSettings({ isipulsaUsername, isipulsaToken, ownerNumber, botName, appVersionCode });
  res.json({
    isipulsaUsername: updated.isipulsaUsername,
    isipulsaTokenMasked: updated.isipulsaToken ? "••••••" + updated.isipulsaToken.slice(-4) : "",
    ownerNumber: updated.ownerNumber,
    botName: updated.botName,
    appVersionCode: updated.appVersionCode,
  });
});

router.get("/isipulsa/balance", async (_req, res) => {
  const settings = loadSettings();
  if (!settings.isipulsaUsername || !settings.isipulsaToken) {
    return void res.json({ username: "", balance: null, balance_str: "Belum dikonfigurasi" });
  }
  const auth = { username: settings.isipulsaUsername, token: settings.isipulsaToken };
  try {
    const resp = await apiGet({ "requests[0]": "balance" }, auth) as {
      success: boolean;
      message?: string;
      balance?: { results?: { balance?: number; balance_str?: string } };
    };
    if (!resp.success) {
      return void res.json({ username: auth.username, balance: null, balance_str: resp.message || "Gagal" });
    }
    const b = resp.balance?.results;
    res.json({
      username: auth.username,
      balance: b?.balance ?? null,
      balance_str: b?.balance_str || `Rp ${(b?.balance || 0).toLocaleString("id-ID")}`,
    });
  } catch (e: unknown) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
