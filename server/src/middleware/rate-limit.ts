import type { Request, RequestHandler } from "express";
import { HttpError } from "../infrastructure/errors/http-error";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let requestCount = 0;

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Small in-memory rate limiter for sensitive endpoints. The API is a single
 * Render service, so a shared Redis store would add cost without improving the
 * guarantee for this deployment.
 */
export function rateLimit(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  key?: (request: Request) => string;
  message?: string;
}): RequestHandler {
  return (req, res, next) => {
    const now = Date.now();
    requestCount += 1;

    if (requestCount % 500 === 0) pruneExpired(now);

    const identity =
      options.key?.(req) ??
      req.ip ??
      req.socket.remoteAddress ??
      "unknown";
    const key = `${options.keyPrefix}:${identity}`;
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    current.count += 1;

    if (current.count > options.max) {
      res.setHeader(
        "Retry-After",
        String(Math.max(1, Math.ceil((current.resetAt - now) / 1_000))),
      );
      next(
        new HttpError(
          429,
          options.message ?? "Too many requests. Please try again shortly.",
          "RATE_LIMITED",
        ),
      );
      return;
    }

    next();
  };
}
