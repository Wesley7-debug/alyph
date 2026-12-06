import type { RequestHandler } from "express";
import {
  deleteContentAsset,
  getContentAsset,
  listContentAssets,
  updateContentAsset,
  uploadContentAsset,
} from "./content.service";
import {
  parseContentId,
  parseContentUpdateInput,
  parseListFilters,
  parseOriginalName,
} from "./content.validators";

export const listContent: RequestHandler = async (req, res) => {
  const filters = parseListFilters(req.query as Record<string, unknown>);
  res.json(await listContentAssets(req.user!.id, filters));
};

export const uploadContent: RequestHandler = async (req, res) => {
  const contentType =
    typeof req.headers["content-type"] === "string"
      ? req.headers["content-type"].split(";")[0]?.trim().toLowerCase()
      : undefined;
  const originalName = parseOriginalName(req.query.filename);

  res
    .status(201)
    .json(
      await uploadContentAsset(
        req.user!.id,
        contentType,
        req.body,
        originalName,
      ),
    );
};

export const getContent: RequestHandler = async (req, res) => {
  const assetId = parseContentId(req.params.assetId);
  res.json(await getContentAsset(req.user!.id, assetId));
};

export const patchContent: RequestHandler = async (req, res) => {
  const assetId = parseContentId(req.params.assetId);
  const input = parseContentUpdateInput(req.body);
  res.json(await updateContentAsset(req.user!.id, assetId, input));
};

export const deleteContent: RequestHandler = async (req, res) => {
  const assetId = parseContentId(req.params.assetId);
  await deleteContentAsset(req.user!.id, assetId);
  res.status(204).end();
};
