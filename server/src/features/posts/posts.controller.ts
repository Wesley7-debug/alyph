import type { RequestHandler } from "express";
import {
  cancelPost as cancelPostService,
  createPost as createPostService,
  deletePost as deletePostService,
  getPost as getPostService,
  listCalendarPosts as listCalendarPostsService,
  listPosts as listPostsService,
  schedulePost as schedulePostService,
  updatePost as updatePostService,
} from "./posts.service";
import {
  parsePostCalendarFilters,
  parsePostFilters,
  parsePostId,
  parsePostGenerationInput,
  parsePostInput,
  parsePostScheduleInput,
  parsePostUpdateInput,
} from "./posts.validators";
import { generatePostDraft as generatePostDraftService } from "./post-generation.service";

export const generatePostDraft: RequestHandler = async (req, res) => {
  const input = parsePostGenerationInput(req.body);
  res.json(await generatePostDraftService(req.user!.id, input));
};

export const listPosts: RequestHandler = async (req, res) => {
  const filters = parsePostFilters(req.query as Record<string, unknown>);
  res.json(await listPostsService(req.user!.id, filters));
};

export const listCalendarPosts: RequestHandler = async (req, res) => {
  const filters = parsePostCalendarFilters(
    req.query as Record<string, unknown>,
  );
  res.json(await listCalendarPostsService(req.user!.id, filters));
};

export const createPost: RequestHandler = async (req, res) => {
  const input = parsePostInput(req.body);
  res.status(201).json(await createPostService(req.user!.id, input));
};

export const getPost: RequestHandler = async (req, res) => {
  const postId = parsePostId(req.params.postId);
  res.json(await getPostService(req.user!.id, postId));
};

export const updatePost: RequestHandler = async (req, res) => {
  const postId = parsePostId(req.params.postId);
  const input = parsePostUpdateInput(req.body);
  res.json(await updatePostService(req.user!.id, postId, input));
};

export const deletePost: RequestHandler = async (req, res) => {
  const postId = parsePostId(req.params.postId);
  await deletePostService(req.user!.id, postId);
  res.status(204).end();
};

export const schedulePost: RequestHandler = async (req, res) => {
  const postId = parsePostId(req.params.postId);
  const input = parsePostScheduleInput(req.body);
  res.json(await schedulePostService(req.user!.id, postId, input));
};

export const cancelPost: RequestHandler = async (req, res) => {
  const postId = parsePostId(req.params.postId);
  res.json(await cancelPostService(req.user!.id, postId));
};
