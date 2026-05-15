import { Router } from "express";
import { loadCatalog, saveCatalog, guessOperator } from "../services/catalog.js";
import { getValidators } from "../services/isipulsa.js";

const router = Router();

router.get("/catalog", (req, res) => {
  const catalog = loadCatalog();
  const operator = req.query.operator as string | undefined;
  const entries = Object.entries(catalog)
    .filter(([, v]) => !operator || v.operator.toLowerCase() === operator.toLowerCase())
    .map(([kode, v]) => ({ kode, ...v }));
  res.json(entries);
});

router.post("/catalog", (req, res) => {
  const { kode, voucherId, nama, harga, operator } = req.body as {
    kode: string; voucherId: string; nama: string; harga: number; operator?: string;
  };
  if (!kode || !voucherId || !nama || harga === undefined) {
    return void res.status(400).json({ error: "Missing required fields" });
  }
  const catalog = loadCatalog();
  if (catalog[kode]) {
    return void res.status(409).json({ error: `Kode '${kode}' already exists` });
  }
  const entry = {
    voucherId,
    nama,
    harga: Number(harga),
    operator: operator || guessOperator(nama),
    createdAt: new Date().toISOString(),
  };
  catalog[kode] = entry;
  saveCatalog(catalog);
  res.status(201).json({ kode, ...entry });
});

router.post("/catalog/import", (req, res) => {
  const { json } = req.body as { json: string };
  if (!json) return void res.status(400).json({ error: "json field required" });

  let items: Record<string, unknown>[] = [];
  try {
    const parsed = JSON.parse(json) as unknown;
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
    return void res.status(400).json({ error: "Invalid JSON" });
  }

  const catalog = loadCatalog();
  let added = 0, skipped = 0;
  const resultItems: string[] = [];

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
    resultItems.push(`${finalKode} — ${nama}`);
    added++;
  }
  saveCatalog(catalog);
  res.json({ added, skipped, items: resultItems });
});

router.get("/catalog/:kode", (req, res) => {
  const catalog = loadCatalog();
  const { kode } = req.params;
  if (!catalog[kode]) return void res.status(404).json({ error: "Not found" });
  res.json({ kode, ...catalog[kode] });
});

router.patch("/catalog/:kode", (req, res) => {
  const catalog = loadCatalog();
  const { kode } = req.params;
  if (!catalog[kode]) return void res.status(404).json({ error: "Not found" });
  const { harga, nama, voucherId } = req.body as { harga?: number; nama?: string; voucherId?: string };
  if (harga !== undefined) catalog[kode].harga = Number(harga);
  if (nama !== undefined) { catalog[kode].nama = nama; catalog[kode].operator = guessOperator(nama); }
  if (voucherId !== undefined) catalog[kode].voucherId = voucherId;
  saveCatalog(catalog);
  res.json({ kode, ...catalog[kode] });
});

router.delete("/catalog/:kode", (req, res) => {
  const catalog = loadCatalog();
  const { kode } = req.params;
  if (!catalog[kode]) return void res.status(404).json({ error: "Not found" });
  delete catalog[kode];
  saveCatalog(catalog);
  res.json({ success: true, message: `Paket '${kode}' deleted` });
});

router.get("/isipulsa/validators", async (_req, res) => {
  try {
    const validators = await getValidators();
    res.json(validators);
  } catch (e: unknown) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
