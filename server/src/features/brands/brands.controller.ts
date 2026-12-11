import type { RequestHandler } from "express";
import {
  parseBrandId,
  parseBrandInput,
  parseBrandUpdateInput,
} from "./brands.validators";
import {
  createBrand as createBrandRecord,
  deleteBrand as deleteBrandRecord,
  getBrand as getBrandRecord,
  listBrands as listBrandRecords,
  updateBrand as updateBrandRecord,
} from "./brands.service";
import { generateBrandProfile as generateBrandProfileService } from "./brands.service";
import { parseBrandGenerationBrief } from "./brands.validators";
import {
  getBrandIntelligenceForUser,
  refreshBrandIntelligence,
} from "./intelligence/brand-intelligence.service";

export const generateBrandProfile: RequestHandler = async (req, res) => {
  const brief = parseBrandGenerationBrief(req.body);
  res.json(await generateBrandProfileService(req.user!.id, brief));
};

export const getBrandIntelligence: RequestHandler = async (req, res) => {
  const brandId = parseBrandId(req.params.brandId);
  res.json(await getBrandIntelligenceForUser(req.user!.id, brandId));
};

export const refreshBrandIntelligenceHandler: RequestHandler = async (
  req,
  res,
) => {
  const brandId = parseBrandId(req.params.brandId);
  res.json(await refreshBrandIntelligence(req.user!.id, brandId));
};

export const listBrands: RequestHandler = async (req, res) => {
  res.json(await listBrandRecords(req.user!.id));
};

export const createBrand: RequestHandler = async (req, res) => {
  const input = parseBrandInput(req.body);
  res.status(201).json(await createBrandRecord(req.user!.id, input));
};

export const getBrand: RequestHandler = async (req, res) => {
  const brandId = parseBrandId(req.params.brandId);
  res.json(await getBrandRecord(req.user!.id, brandId));
};

export const updateBrand: RequestHandler = async (req, res) => {
  const brandId = parseBrandId(req.params.brandId);
  const input = parseBrandUpdateInput(req.body);
  res.json(await updateBrandRecord(req.user!.id, brandId, input));
};

export const deleteBrand: RequestHandler = async (req, res) => {
  const brandId = parseBrandId(req.params.brandId);
  await deleteBrandRecord(req.user!.id, brandId);
  res.status(204).end();
};
