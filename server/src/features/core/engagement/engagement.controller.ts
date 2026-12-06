import type { RequestHandler } from "express";
import {
  approveEngagement,
  generateEngagementDraft,
  getConversation,
  getEngagementAutonomySettings,
  ignoreEngagement,
  listEngagement,
  publishEngagement,
  rejectEngagement,
  reopenEngagement,
  replyEngagement,
  syncEngagement,
  updateEngagementAutonomySettings,
  updateEngagementDraft,
} from "./engagement.service";
import {
  parseEngagementAutonomyInput,
  parseEngagementDraftInput,
  parseEngagementDraftUpdate,
  parseEngagementFilters,
  parseEngagementItemId,
  parseEngagementPublishInput,
  parseEngagementRejectInput,
  parseEngagementReplyInput,
  parseEngagementSyncInput,
} from "./engagement.validators";

export const listEngagementHandler: RequestHandler = async (req, res) => {
  const filters = parseEngagementFilters(
    req.query as Record<string, unknown>,
  );
  res.json(await listEngagement(req.user!.id, filters));
};

export const getConversationHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  res.json(await getConversation(req.user!.id, itemId));
};

export const syncEngagementHandler: RequestHandler = async (req, res) => {
  const input = parseEngagementSyncInput(req.body);
  res.json(await syncEngagement(req.user!.id, input));
};

export const getEngagementAutonomyHandler: RequestHandler = async (
  req,
  res,
) => {
  res.json(await getEngagementAutonomySettings(req.user!.id));
};

export const updateEngagementAutonomyHandler: RequestHandler = async (
  req,
  res,
) => {
  const input = parseEngagementAutonomyInput(req.body);
  res.json(await updateEngagementAutonomySettings(req.user!.id, input));
};

export const generateEngagementDraftHandler: RequestHandler = async (
  req,
  res,
) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  const input = parseEngagementDraftInput(req.body);
  res.json(await generateEngagementDraft(req.user!.id, itemId, input));
};

export const updateEngagementDraftHandler: RequestHandler = async (
  req,
  res,
) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  const input = parseEngagementDraftUpdate(req.body);
  res.json(await updateEngagementDraft(req.user!.id, itemId, input));
};

export const approveEngagementHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  res.json(await approveEngagement(req.user!.id, itemId));
};

export const rejectEngagementHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  const input = parseEngagementRejectInput(req.body);
  res.json(await rejectEngagement(req.user!.id, itemId, input));
};

export const publishEngagementHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  const input = parseEngagementPublishInput(req.body);
  res.json(await publishEngagement(req.user!.id, itemId, input));
};

export const replyEngagementHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  const input = parseEngagementReplyInput(req.body);
  res.json(await replyEngagement(req.user!.id, itemId, input));
};

export const ignoreEngagementHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  res.json(await ignoreEngagement(req.user!.id, itemId));
};

export const reopenEngagementHandler: RequestHandler = async (req, res) => {
  const itemId = parseEngagementItemId(req.params.itemId);
  res.json(await reopenEngagement(req.user!.id, itemId));
};
