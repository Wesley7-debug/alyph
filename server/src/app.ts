import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { requestLogger } from "./middleware/request-logger";
import "./integrations/ai/providers/register";
import "./integrations/social-platforms/providers/register";
import { apiRouter } from "./routes";
import { billingWebhookRouter } from "./features/billing/billing.webhook.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // The API can be reached directly as well as through a local tunnel. Do not
  // trust caller-supplied X-Forwarded-* headers for IP/protocol decisions.
  app.set("trust proxy", false);

  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN.split(",").map((origin) => origin.trim()),
      credentials: true,
    }),
  );

  app.use(requestLogger);
  // Polar signatures require the exact request bytes, so this route must be
  // mounted before Express parses JSON bodies.
  app.use("/api/webhooks/polar", express.raw({ type: "application/json", limit: "256kb" }), billingWebhookRouter);
  app.use(express.json({ limit: "1mb" }));

  app.use("/api", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
