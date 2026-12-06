import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { retryPost } from "./publishing.controller";

const router = Router();

router.use(requireAuth);

router.post("/posts/:postId/retry", retryPost);

export { router as publishingRouter };
