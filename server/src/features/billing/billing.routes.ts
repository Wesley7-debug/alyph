import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit";
import { getOverview, postCheckout, postPortal } from "./billing.controller";

const router = Router();
router.use(requireAuth);
router.get("/", getOverview);
router.post("/checkout", rateLimit({ windowMs: 60_000, max: 5, keyPrefix: "billing-checkout", key: (req) => req.user?.id ?? "authenticated" }), postCheckout);
router.post("/portal", rateLimit({ windowMs: 60_000, max: 10, keyPrefix: "billing-portal", key: (req) => req.user?.id ?? "authenticated" }), postPortal);

export { router as billingRouter };
