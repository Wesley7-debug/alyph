import { Router } from "express";
import { postPolarWebhook } from "./billing.controller";

const router = Router();
router.post("/", postPolarWebhook);
export { router as billingWebhookRouter };
