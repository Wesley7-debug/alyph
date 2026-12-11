import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit";
import {
  createBrand,
  deleteBrand,
  generateBrandProfile,
  getBrand,
  getBrandIntelligence,
  listBrands,
  refreshBrandIntelligenceHandler,
  updateBrand,
} from "./brands.controller";

const router = Router();

router.use(requireAuth);

const brandProfileGenerationLimit = rateLimit({
  windowMs: 10 * 60_000,
  max: 5,
  keyPrefix: "brand-profile-generation",
  key: (req) => req.user?.id ?? "authenticated",
  message: "Brand profile generation is temporarily rate limited. Try again later.",
});

router.get("/", listBrands);
router.post("/generate", brandProfileGenerationLimit, generateBrandProfile);
router.post("/", createBrand);

router.get("/:brandId/intelligence", getBrandIntelligence);
router.post(
  "/:brandId/intelligence/refresh",
  brandProfileGenerationLimit,
  refreshBrandIntelligenceHandler,
);

router.get("/:brandId", getBrand);
router.patch("/:brandId", updateBrand);
router.delete("/:brandId", deleteBrand);

export { router as brandsRouter };
