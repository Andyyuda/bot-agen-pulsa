import { Router } from "express";
import { getBotState, logoutBot, restartBot } from "../services/whatsapp.js";

const router = Router();

router.get("/bot/status", (_req, res) => {
  const state = getBotState();
  res.json({
    connected: state.connected,
    state: state.state,
    qr: state.qrDataUrl ?? null,
    phone: state.phone ?? null,
    name: state.name ?? null,
    uptime: state.startedAt ? Math.floor((Date.now() - state.startedAt) / 1000) : null,
  });
});

router.post("/bot/logout", async (_req, res) => {
  try {
    await logoutBot();
    res.json({ success: true, message: "Bot logged out successfully" });
  } catch (e: unknown) {
    res.status(500).json({ success: false, message: (e as Error).message });
  }
});

router.post("/bot/restart", async (_req, res) => {
  try {
    restartBot().catch(() => {});
    res.json({ success: true, message: "Bot restarting..." });
  } catch (e: unknown) {
    res.status(500).json({ success: false, message: (e as Error).message });
  }
});

export default router;
