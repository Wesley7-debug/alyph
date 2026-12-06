import { Router } from "express";
import { requireAuth } from "../../../middleware/auth.middleware";
import { rateLimit } from "../../../middleware/rate-limit";
import {
  approveEngagementHandler,
  generateEngagementDraftHandler,
  getConversationHandler,
  getEngagementAutonomyHandler,
  ignoreEngagementHandler,
  listEngagementHandler,
  publishEngagementHandler,
  rejectEngagementHandler,
  reopenEngagementHandler,
  replyEngagementHandler,
  syncEngagementHandler,
  updateEngagementAutonomyHandler,
  updateEngagementDraftHandler,
} from "./engagement.controller";

const router = Router();

router.use(requireAuth);

const replyDraftGenerationLimit = rateLimit({
  windowMs: 10 * 60_000,
  max: 20,
  keyPrefix: "engagement-draft-generation",
  key: (req) => req.user?.id ?? "authenticated",
  message: "Reply draft generation is temporarily rate limited. Try again later.",
});

router.get("/", listEngagementHandler);
router.post("/sync", syncEngagementHandler);
router.get("/autonomy", getEngagementAutonomyHandler);
router.put("/autonomy", updateEngagementAutonomyHandler);

// Keep item routes after the static routes above.
router.get("/:itemId", getConversationHandler);
router.patch("/:itemId", updateEngagementDraftHandler);
router.post(
  "/:itemId/draft",
  replyDraftGenerationLimit,
  generateEngagementDraftHandler,
);
router.post("/:itemId/approve", approveEngagementHandler);
router.post("/:itemId/reject", rejectEngagementHandler);
router.post("/:itemId/publish", publishEngagementHandler);
router.post("/:itemId/reply", replyEngagementHandler);
router.post("/:itemId/ignore", ignoreEngagementHandler);
router.post("/:itemId/reopen", reopenEngagementHandler);

export { router as engagementRouter };
