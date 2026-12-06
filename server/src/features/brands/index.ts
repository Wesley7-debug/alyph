import type { AlyphModule } from "../module.types";
import { brandsRouter } from "./brands.routes";

/**
 * Brand profiles and AI brand memory.
 *
 * Surface:
 * - GET/POST  /api/brands
 * - GET/PATCH/DELETE /api/brands/:brandId
 */
export const brandsModule: AlyphModule = {
  key: "brands",
  name: "Brand profiles",
  description:
    "Brand identity, voice, audience, offers and the AI memory that keeps generated content on-brand.",
  route: "/brands",
  router: brandsRouter,
};
