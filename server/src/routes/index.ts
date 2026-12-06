import { Router } from "express";
import { modules } from "../features";
import { blueskyOAuthRouter } from "../features/social-accounts/bluesky-oauth.routes";
import { xOAuthRouter } from "../features/social-accounts/x-oauth.routes";
import { authRouter } from "../features/auth/auth.routes";
import { healthRouter } from "../features/health/health.routes";

const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/oauth/bluesky", blueskyOAuthRouter);
router.use("/oauth/x", xOAuthRouter);

// Product features. Each owns its own folder under `server/src/features/`.
for (const module of modules) {
  router.use(module.route, module.router);
}

export { router as apiRouter };
