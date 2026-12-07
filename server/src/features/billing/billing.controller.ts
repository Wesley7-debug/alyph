import type { RequestHandler } from "express";
import { HttpError } from "../../infrastructure/errors/http-error";
import { createCheckout, createCustomerPortal, getBillingOverview, processPolarWebhook } from "./billing.service";

const getOverview: RequestHandler = async (req, res) => {
  res.json(await getBillingOverview(req.user!.id));
};

const postCheckout: RequestHandler = async (req, res) => {
  const plan = req.body?.plan;
  const idempotencyKey = req.get("Idempotency-Key") ?? req.body?.idempotencyKey;
  if (plan !== "monthly" && plan !== "pro") throw new HttpError(400, "Choose a valid paid plan.", "INVALID_BILLING_PLAN");
  if (typeof idempotencyKey !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(idempotencyKey)) {
    throw new HttpError(400, "A valid checkout idempotency key is required.", "INVALID_IDEMPOTENCY_KEY");
  }
  res.json(await createCheckout(req.user!.id, plan, idempotencyKey));
};

const postPortal: RequestHandler = async (req, res) => {
  res.json(await createCustomerPortal(req.user!.id));
};

const postPolarWebhook: RequestHandler = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw new HttpError(400, "The billing webhook body is invalid.", "INVALID_WEBHOOK_BODY");
  try {
    res.json(await processPolarWebhook(req.body, req.headers));
  } catch (error) {
    if (error instanceof Error && error.name === "PolarWebhookVerificationError") {
      res.status(403).json({ error: { message: "Invalid billing webhook signature.", code: "INVALID_WEBHOOK_SIGNATURE" } });
      return;
    }
    throw error;
  }
};

export { getOverview, postCheckout, postPortal, postPolarWebhook };
