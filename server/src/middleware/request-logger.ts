import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { logger } from "../infrastructure/logging/logger";

const log = logger.child({ module: "http" });

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = process.hrtime.bigint();
  const suppliedRequestId = req.get("x-request-id")?.trim();
  const requestId =
    suppliedRequestId && /^[A-Za-z0-9_-]{1,128}$/.test(suppliedRequestId)
      ? suppliedRequestId
      : randomUUID();

  res.locals.requestId = requestId;
  res.setHeader("x-request-id", requestId);

  res.on("finish", () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const meta = {
      requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      status: res.statusCode,
      durationMs: Number(durationMs.toFixed(1)),
      ip: req.ip,
    };

    if (res.statusCode >= 500) {
      log.error("Request failed", meta);
    } else if (res.statusCode >= 400) {
      log.warn("Request rejected", meta);
    } else {
      log.info("Request completed", meta);
    }
  });

  next();
};
