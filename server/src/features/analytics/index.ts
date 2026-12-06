import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit";
import {
  getAnalyticsOverviewHandler,
  refreshAnalyticsHandler,
} from "./analytics.controller";

const router = Router();

router.use(requireAuth);

router.use(
  rateLimit({
    windowMs: 60_000,
    max: 120,
    keyPrefix: "analytics",
    key: (req) => req.user?.id ?? req.ip ?? "anonymous",
    message: "Too many analytics requests. Please wait a moment.",
  }),
);

router.get("/", getAnalyticsOverviewHandler);
router.post(
  "/refresh",
  rateLimit({
    windowMs: 10 * 60_000,
    max: 8,
    keyPrefix: "analytics-refresh",
    key: (req) => req.user?.id ?? req.ip ?? "anonymous",
    message: "Analytics was refreshed recently. Please try again shortly.",
  }),
  refreshAnalyticsHandler,
);

/**
 * Cross-platform performance analytics built from published posts and the
 * metric JSON on the existing agent policy. It intentionally has no separate
 * analytics table, so refreshing metrics does not add a migration surface.
 */
export const analyticsModule = {
  key: "analytics",
  name: "Analytics",
  description:
    "Performance, audience and content insights normalised across X, Bluesky and LinkedIn.",
  route: "/analytics",
  router,
};
