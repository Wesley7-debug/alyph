import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit";
import {
  cancelPost,
  createPost,
  deletePost,
  generatePostDraft,
  getPost,
  listCalendarPosts,
  listPosts,
  schedulePost,
  updatePost,
} from "./posts.controller";

const router = Router();

router.use(requireAuth);

const postGenerationLimit = rateLimit({
  windowMs: 10 * 60_000,
  max: 12,
  keyPrefix: "post-generation",
  key: (req) => req.user?.id ?? "authenticated",
  message: "Post generation is temporarily rate limited. Try again later.",
});

router.get("/", listPosts);
router.post("/generate", postGenerationLimit, generatePostDraft);
router.post("/", createPost);
// Keep the calendar route before `/:postId` so it is not parsed as an id.
router.get("/calendar", listCalendarPosts);
router.get("/:postId", getPost);
router.patch("/:postId", updatePost);
router.delete("/:postId", deletePost);
router.post("/:postId/schedule", schedulePost);
router.post("/:postId/cancel", cancelPost);

export { router as postsRouter };
