import { Router } from "express";
import {
  requireAdmin,
  requireAuth,
} from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit";
import {
  getMonitoringOverviewHandler,
  verifyMonitoringHandler,
} from "./monitoring.controller";

const router = Router();

router.use(requireAuth, requireAdmin);
router.use(
  rateLimit({
    windowMs: 60_000,
    max: 120,
    keyPrefix: "admin-monitoring",
    key: (req) => req.user?.id ?? "admin",
    message: "Too many monitoring requests. Please wait a moment.",
  }),
);

router.get("/", getMonitoringOverviewHandler);
router.post("/verify", verifyMonitoringHandler);

export { router as monitoringRouter };
