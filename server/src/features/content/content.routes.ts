import express, { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  deleteContent,
  getContent,
  listContent,
  patchContent,
  uploadContent,
} from "./content.controller";
import {
  CONTENT_MIME_TYPES,
  MAX_CONTENT_BYTES,
} from "./content-storage";

const router = Router();

router.use(requireAuth);

router.get("/", listContent);
router.post(
  "/",
  express.raw({
    type: [...CONTENT_MIME_TYPES],
    limit: MAX_CONTENT_BYTES,
  }),
  uploadContent,
);

router.get("/:assetId", getContent);
router.patch("/:assetId", patchContent);
router.delete("/:assetId", deleteContent);

export { router as contentRouter };
