import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { logout, me } from "./auth.controller";

const router = Router();

router.get("/me", requireAuth, me);
router.post("/logout", logout);

export { router as authRouter };
