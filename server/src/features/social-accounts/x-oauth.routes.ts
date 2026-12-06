import { Router } from "express";
import { xOAuthCallback } from "./x-oauth.controller";

const router = Router();

router.get("/callback", xOAuthCallback);

export { router as xOAuthRouter };
