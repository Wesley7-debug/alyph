import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import type { Request } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./env";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { authRouter } from "./routes/auth.routes";
import { businessRouter } from "./routes/business.routes";
import { contactRouter } from "./routes/contact.routes";
import { conversationRouter } from "./routes/conversation.routes";
import { dashboardRouter } from "./routes/dashboard.routes";
import { templateRouter } from "./routes/template.routes";
import { whatsappWebhookRouter } from "./routes/webhook.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN.split(",").map((origin) => origin.trim()),
      credentials: true,
    }),
  );

  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buffer) => {
        (req as Request).rawBody = Buffer.from(buffer);
      },
    }),
  );
  app.use(cookieParser());

  if (!env.isProd) {
    app.use(morgan("dev"));
  }

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "alyph-api",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/businesses", businessRouter);
  app.use("/api/contacts", contactRouter);
  app.use("/api/conversations", conversationRouter);
  app.use("/api/templates", templateRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/webhooks/whatsapp", whatsappWebhookRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
