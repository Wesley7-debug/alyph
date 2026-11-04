import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../env";
import { HttpError } from "../lib/http-error";
import { isUniqueConstraintError } from "../lib/prisma-errors";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new HttpError(
      404,
      `Route ${req.method} ${req.originalUrl} was not found`,
      "NOT_FOUND",
    ),
  );
};

export const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next,
) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: {
        message: error.message,
        code: error.code,
        details: error.details,
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        message: "Please check the highlighted fields",
        code: "VALIDATION_ERROR",
        details: error.flatten(),
      },
    });
    return;
  }

  if (isUniqueConstraintError(error)) {
    res.status(409).json({
      error: {
        message: "A record with that value already exists",
        code: "CONFLICT",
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
        message: "The request body is not valid JSON",
        code: "INVALID_JSON",
      },
    });
    return;
  }

  console.error("[api:error]", error);

  res.status(500).json({
    error: {
      message: env.isProd
        ? "Something went wrong on our side"
        : error instanceof Error
          ? error.message
          : String(error),
      code: "INTERNAL_ERROR",
    },
  });
};
