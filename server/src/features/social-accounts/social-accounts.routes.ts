import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  deleteBlueskyConnection,
  deleteXConnection,
  getBlueskyStatus,
  getXStatus,
  initiateBlueskyConnection,
  initiateXConnection,
  listConnectedSocialAccounts,
  updatePermissions,
} from "./social-accounts.controller";

const router = Router();

router.use(requireAuth);

router.get("/", listConnectedSocialAccounts);

router.post("/bluesky/connect", initiateBlueskyConnection);
router.get("/bluesky/status", getBlueskyStatus);
router.delete("/bluesky", deleteBlueskyConnection);

router.post("/x/connect", initiateXConnection);
router.get("/x/status", getXStatus);
router.delete("/x", deleteXConnection);

router.patch("/:platform/permissions", updatePermissions);

export { router as socialAccountsRouter };
