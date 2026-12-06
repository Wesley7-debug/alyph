import type { AlyphModule } from "../module.types";
import { postsRouter } from "./posts.routes";

/**
 * Posts, drafts, scheduling and the calendar.
 *
 * The module owns authoring, schedule/cancel and calendar reads. Publishing
 * execution is handled by `server/src/workers/posts-publish.worker.ts`.
 */
export const postsModule: AlyphModule = {
  key: "posts",
  name: "Posts & calendar",
  description:
    "Manual post creation, scheduling, and the calendar view across connected accounts.",
  route: "/posts",
  router: postsRouter,
};
