import { Router } from "express";
import { rateLimit } from "../../middleware/rate-limit";
import { getHealth, getKeepAlive } from "./health.controller";

const router = Router();

router.get("/", getHealth);
router.get(
  "/keep-alive",
  rateLimit({
    windowMs: 60_000,
    max: 30,
    keyPrefix: "keep-alive",
    message: "Too many keep-alive requests.",
  }),
  getKeepAlive,
);

export { router as healthRouter };
