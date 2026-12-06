import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit";
import {
  approveAgentActionHandler,
  getAgentStatusHandler,
  listAgentActionsHandler,
  rejectAgentActionHandler,
  triggerAnalyzeHandler,
  triggerDiscoverHandler,
  triggerObserveHandler,
  updateAgentPolicyHandler,
} from "./agent.controller";

const router = Router();

router.use(requireAuth);

const manualAgentRunLimit = rateLimit({
  windowMs: 60_000,
  max: 6,
  keyPrefix: "manual-agent-run",
  key: (req) => req.user?.id ?? "authenticated",
  message: "The operator has been triggered several times. Wait a moment and try again.",
});

router.get("/", getAgentStatusHandler);
router.patch("/policy", updateAgentPolicyHandler);
router.get("/actions", listAgentActionsHandler);
router.post("/actions/:actionId/approve", approveAgentActionHandler);
router.post("/actions/:actionId/reject", rejectAgentActionHandler);
router.post("/observe", manualAgentRunLimit, triggerObserveHandler);
router.post("/analyze", manualAgentRunLimit, triggerAnalyzeHandler);
router.post("/discover", manualAgentRunLimit, triggerDiscoverHandler);

export { router as agentRouter };
