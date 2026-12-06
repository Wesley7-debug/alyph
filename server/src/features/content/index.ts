import type { AlyphModule } from "../module.types";
import { contentRouter } from "./content.routes";

/**
 * Reusable images and videos with alt text, tags and signed read URLs.
 *
 * Surface:
 * - GET/POST          /api/content
 * - GET/PATCH/DELETE  /api/content/:assetId
 */
export const contentModule: AlyphModule = {
  key: "content",
  name: "Content library",
  description:
    "Reusable images and videos with tags, alt text and Neon Object Storage.",
  route: "/content",
  router: contentRouter,
};
