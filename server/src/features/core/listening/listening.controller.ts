import type { RequestHandler } from "express";
import {
  analyzeMentions,
  createKeyword,
  deleteKeyword,
  getListeningMonitor,
  getListeningSettings,
  getMention,
  listMentions,
  syncMentions,
  updateKeyword,
  updateListeningKeywords,
  updateMentionStatus,
} from "./listening.service";
import {
  parseAnalyzeMentionsInput,
  parseListeningFilters,
  parseListeningKeywordCreate,
  parseListeningKeywordId,
  parseListeningKeywordUpdate,
  parseListeningKeywordsInput,
  parseListeningMentionId,
  parseListeningMentionUpdate,
  parseListeningSyncInput,
} from "./listening.validators";

export const getListeningMonitorHandler: RequestHandler = async (req, res) => {
  res.json(await getListeningMonitor(req.user!.id));
};

export const getListeningSettingsHandler: RequestHandler = async (
  req,
  res,
) => {
  res.json(await getListeningSettings(req.user!.id));
};

export const updateListeningKeywordsHandler: RequestHandler = async (
  req,
  res,
) => {
  const input = parseListeningKeywordsInput(req.body);
  res.json(await updateListeningKeywords(req.user!.id, input));
};

export const createKeywordHandler: RequestHandler = async (req, res) => {
  const input = parseListeningKeywordCreate(req.body);
  res.status(201).json(await createKeyword(req.user!.id, input));
};

export const updateKeywordHandler: RequestHandler = async (req, res) => {
  const keywordId = parseListeningKeywordId(req.params.keywordId);
  const input = parseListeningKeywordUpdate(req.body);
  res.json(await updateKeyword(req.user!.id, keywordId, input));
};

export const deleteKeywordHandler: RequestHandler = async (req, res) => {
  const keywordId = parseListeningKeywordId(req.params.keywordId);
  await deleteKeyword(req.user!.id, keywordId);
  res.status(204).end();
};

export const listMentionsHandler: RequestHandler = async (req, res) => {
  const filters = parseListeningFilters(req.query as Record<string, unknown>);
  res.json(await listMentions(req.user!.id, filters));
};

export const getMentionHandler: RequestHandler = async (req, res) => {
  const mentionId = parseListeningMentionId(req.params.mentionId);
  res.json(await getMention(req.user!.id, mentionId));
};

export const updateMentionHandler: RequestHandler = async (req, res) => {
  const mentionId = parseListeningMentionId(req.params.mentionId);
  const input = parseListeningMentionUpdate(req.body);
  res.json(await updateMentionStatus(req.user!.id, mentionId, input));
};

export const syncMentionsHandler: RequestHandler = async (req, res) => {
  const input = parseListeningSyncInput(req.body);
  res.json(await syncMentions(req.user!.id, input));
};

export const analyzeMentionsHandler: RequestHandler = async (req, res) => {
  const input = parseAnalyzeMentionsInput(req.body);
  res.json(await analyzeMentions(req.user!.id, input));
};
