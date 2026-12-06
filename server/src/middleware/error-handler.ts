import type { ErrorRequestHandler, RequestHandler } from "express";
import { env } from "../config/env";
import { HttpError } from "../infrastructure/errors/http-error";
import { logger } from "../infrastructure/logging/logger";
import {
  getPrismaErrorInfo,
  isDatabaseConnectionError,
  isMissingColumnError,
  isMissingTableError,
  isUniqueConstraintError,
  prismaErrorHint,
} from "../infrastructure/database/prisma-errors";

const log = logger.child({ module: "error-handler" });

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(
    new HttpError(
      404,
      "We couldn't find what you were looking for.",
      "NOT_FOUND",
    ),
  );
};

export const errorHandler: ErrorRequestHandler = (
  error,
  req,
  res,
  _next,
) => {
  // If a response already started, Express cannot send a second one. Handing
  // the error back lets the HTTP server close cleanly instead of emitting a
  // truncated (invalid) response through the proxy.
  if (res.headersSent) {
    _next(error);
    return;
  }

  const requestId =
    typeof res.locals.requestId === "string"
      ? res.locals.requestId
      : undefined;

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    (error as { type?: unknown }).type === "entity.too.large"
  ) {
    res.status(413).json({
      error: {
        message: "That request is too large to process.",
        code: "PAYLOAD_TOO_LARGE",
        requestId,
      },
    });
    return;
  }

  if (error instanceof HttpError) {
    if (error.status >= 500) {
      log.error("Request failed with a handled server error", {
        requestId,
        method: req.method,
        path: req.originalUrl.split("?")[0],
        status: error.status,
        code: error.code,
        details: error.details,
        error,
      });
    }

    res.status(error.status).json({
      error: {
        message: error.message,
        code: error.code,
        details: error.details,
        requestId,
      },
    });
    return;
  }

  if (isUniqueConstraintError(error)) {
    res.status(409).json({
      error: {
        message: "That value is already in use. Try a different one.",
        code: "CONFLICT",
        requestId,
      },
    });
    return;
  }

  if (isMissingTableError(error) || isMissingColumnError(error)) {
    const prisma = getPrismaErrorInfo(error);
    const hint = prismaErrorHint(error);

    log.error("Database schema is out of date", {
      requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      prisma,
      hint,
      error,
    });

    res.status(503).json({
      error: {
        message: "Alyph's database needs a quick update. Please try again shortly.",
        code: "DATABASE_SCHEMA_OUT_OF_DATE",
        details: env.isProd ? undefined : { hint, prisma },
        requestId,
      },
    });
    return;
  }

  if (isDatabaseConnectionError(error)) {
    const prisma = getPrismaErrorInfo(error);
    const hint = prismaErrorHint(error);

    log.error("Database connection failed", {
      requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      prisma,
      hint,
      error,
    });

    res.status(503).json({
      error: {
        message:
          "Alyph can't reach the database right now. Please try again shortly.",
        code: "DATABASE_UNAVAILABLE",
        details: env.isProd ? undefined : { hint, prisma },
        requestId,
      },
    });
    return;
  }

  if (
    error &&
    typeof error === "object" &&
    "type" in error &&
    (error as { type?: string }).type === "entity.parse.failed"
  ) {
    res.status(400).json({
      error: {
        message: "We couldn't read that request. Please try again.",
        code: "INVALID_JSON",
        requestId,
      },
    });
    return;
  }

  const prisma = getPrismaErrorInfo(error);
  const hint = prismaErrorHint(error);

  log.error("Unhandled request error", {
    requestId,
    method: req.method,
    path: req.originalUrl.split("?")[0],
    ...(prisma ? { prisma } : {}),
    ...(hint ? { hint } : {}),
    error,
  });

  res.status(500).json({
    error: {
      message: "Something went wrong on our side. Please try again.",
      code: "INTERNAL_ERROR",
      details: env.isProd
        ? undefined
        : {
            message:
              error instanceof Error ? error.message : String(error),
          },
      requestId,
    },
  });
};
