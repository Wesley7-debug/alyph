import { Router } from "express";
import {
  blueskyOAuthCallback,
  getBlueskyClientMetadata,
  getBlueskyJwks,
} from "./bluesky-oauth.controller";

const router = Router();

router.get("/client-metadata.json", getBlueskyClientMetadata);
router.get("/jwks.json", getBlueskyJwks);
router.get("/callback", blueskyOAuthCallback);

export { router as blueskyOAuthRouter };
