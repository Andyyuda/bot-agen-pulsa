import { Router } from "express";
import { apiGet } from "../services/isipulsa.js";
import { loadSettings } from "../services/settings.js";

const router = Router();

router.get("/transactions", async (req, res) => {
  const settings = loadSettings();
  const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);

  if (!settings.isipulsaUsername || !settings.isipulsaToken) {
    return void res.json({ total: null, results: [] });
  }

  const auth = { username: settings.isipulsaUsername, token: settings.isipulsaToken };
  try {
    const resp = await apiGet(
      { "requests[1]": "transactions", "requests[1][limit]": String(limit) },
      auth
    ) as {
      success: boolean;
      message?: string;
      transactions?: {
        results?: {
          total?: number;
          results?: Array<{
            id?: string;
            voucher?: { name?: string; id?: string };
            phone?: string;
            price_str?: string;
            date?: string;
            is_success: boolean;
            is_in_process: boolean;
            is_refund: boolean;
          }>;
        };
      };
    };

    if (!resp.success) {
      return void res.json({ total: null, results: [] });
    }

    const raw = resp.transactions?.results;
    const results = (raw?.results || []).map((t) => ({
      id: t.id ?? null,
      voucher_name: t.voucher?.name || "-",
      voucher_id: t.voucher?.id ?? null,
      phone: t.phone || "",
      price_str: t.price_str || "",
      date: t.date || "",
      is_success: t.is_success,
      is_in_process: t.is_in_process,
      is_refund: t.is_refund,
    }));

    res.json({ total: raw?.total ?? null, results });
  } catch (e: unknown) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
