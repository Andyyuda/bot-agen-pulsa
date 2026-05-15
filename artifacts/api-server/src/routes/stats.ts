import { Router } from "express";
import { loadCatalog } from "../services/catalog.js";
import { getBotState } from "../services/whatsapp.js";
import { apiGet } from "../services/isipulsa.js";
import { loadSettings } from "../services/settings.js";

const router = Router();

router.get("/stats", async (_req, res) => {
  const catalog = loadCatalog();
  const entries = Object.values(catalog);
  const totalPaket = entries.length;

  const operatorMap: Record<string, number> = {};
  for (const e of entries) {
    operatorMap[e.operator] = (operatorMap[e.operator] || 0) + 1;
  }
  const totalOperators = Object.keys(operatorMap).length;
  const operatorBreakdown = Object.entries(operatorMap).map(([operator, count]) => ({ operator, count }));

  const botState = getBotState();
  const botConnected = botState.connected;

  let recentTransactions = 0;
  let successfulTransactions = 0;

  const settings = loadSettings();
  if (settings.isipulsaUsername && settings.isipulsaToken) {
    try {
      const auth = { username: settings.isipulsaUsername, token: settings.isipulsaToken };
      const resp = await apiGet(
        { "requests[1]": "transactions", "requests[1][limit]": "20" },
        auth
      ) as {
        success: boolean;
        transactions?: { results?: { total?: number; results?: Array<{ is_success: boolean }> } };
      };
      if (resp.success) {
        const results = resp.transactions?.results?.results || [];
        recentTransactions = results.length;
        successfulTransactions = results.filter((t) => t.is_success).length;
      }
    } catch {}
  }

  res.json({
    totalPaket,
    totalOperators,
    recentTransactions,
    successfulTransactions,
    botConnected,
    operatorBreakdown,
  });
});

export default router;
