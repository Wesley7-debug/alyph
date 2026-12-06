import { Router } from "express";
import { requireAuth } from "../../../middleware/auth.middleware";
import {
  analyzeMentionsHandler,
  createKeywordHandler,
  deleteKeywordHandler,
  getListeningMonitorHandler,
  getListeningSettingsHandler,
  getMentionHandler,
  listMentionsHandler,
  syncMentionsHandler,
  updateKeywordHandler,
  updateListeningKeywordsHandler,
  updateMentionHandler,
} from "./listening.controller";

const router = Router();

router.use(requireAuth);

router.get("/", getListeningMonitorHandler);
router.get("/settings", getListeningSettingsHandler);
router.get("/keywords", getListeningSettingsHandler);
router.put("/keywords", updateListeningKeywordsHandler);
router.post("/keywords", createKeywordHandler);
router.patch("/keywords/:keywordId", updateKeywordHandler);
router.delete("/keywords/:keywordId", deleteKeywordHandler);
router.get("/mentions", listMentionsHandler);
router.get("/mentions/:mentionId", getMentionHandler);
router.patch("/mentions/:mentionId", updateMentionHandler);
router.post("/sync", syncMentionsHandler);
router.post("/analyze", analyzeMentionsHandler);

export { router as listeningRouter };
