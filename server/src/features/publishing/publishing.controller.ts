import type { RequestHandler } from "express";
import { parsePostId } from "../posts/posts.validators";
import { retryPostPublications } from "./publishing.service";

export const retryPost: RequestHandler = async (req, res) => {
  const postId = parsePostId(req.params.postId);
  res.json(await retryPostPublications(req.user!.id, postId));
};
