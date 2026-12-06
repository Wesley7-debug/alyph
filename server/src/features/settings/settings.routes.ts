import express, { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  deleteAvatar,
  getSettings,
  patchPreferences,
  patchProfile,
  putAvatar,
} from "./settings.controller";
import { MAX_AVATAR_BYTES } from "./avatar-storage";

const router = Router();

router.use(requireAuth);

router.get("/", getSettings);
router.patch("/profile", patchProfile);
router.patch("/preferences", patchPreferences);
router.put(
  "/avatar",
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp"],
    limit: MAX_AVATAR_BYTES,
  }),
  putAvatar,
);
router.delete("/avatar", deleteAvatar);

export { router as settingsRouter };
