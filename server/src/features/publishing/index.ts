import type { AlyphModule } from "../module.types";
import { publishingRouter } from "./publishing.routes";

/**
 * Publishing orchestration and delivery status.
 *
 * Network calls live in
 * `server/src/integrations/social-platforms/providers/*`; execution happens in
 * `server/src/workers/posts-publish.worker.ts`. This module exposes the manual
 * retry action and keeps the queue's public surface separate from the post
 * authoring endpoints.
 */
export const publishingModule: AlyphModule = {
  key: "publishing",
  name: "Publishing",
  description:
    "The publishing queue, per-platform delivery state and retry handling.",
  route: "/publishing",
  router: publishingRouter,
};
