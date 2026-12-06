import { Router } from "express";
import { requireAuth } from "../../../middleware/auth.middleware";
import { rateLimit } from "../../../middleware/rate-limit";
import {
  approveStrategyHandler,
  generateStrategyHandler,
  getStrategyHandler,
  listStrategiesHandler,
  planStrategyHandler,
} from "./strategies.controller";

const router = Router();

router.use(requireAuth);

const strategyGenerationLimit = rateLimit({
  windowMs: 10 * 60_000,
  max: 6,
  keyPrefix: "strategy-generation",
  key: (req) => req.user?.id ?? "authenticated",
  message: "Strategy generation is temporarily rate limited. Try again later.",
});

router.get("/", listStrategiesHandler);
router.post("/generate", strategyGenerationLimit, generateStrategyHandler);
router.get("/:strategyId", getStrategyHandler);
router.post("/:strategyId/approve", approveStrategyHandler);
router.post("/:strategyId/plan", planStrategyHandler);

export { router as strategiesRouter };
