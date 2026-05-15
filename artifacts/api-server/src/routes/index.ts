import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import botRouter from "./bot.js";
import catalogRouter from "./catalog.js";
import transactionsRouter from "./transactions.js";
import settingsRouter from "./settings.js";
import statsRouter from "./stats.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(botRouter);
router.use(catalogRouter);
router.use(transactionsRouter);
router.use(settingsRouter);
router.use(statsRouter);

export default router;
