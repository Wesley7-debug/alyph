import type { RequestHandler } from "express";
import { HttpError } from "../infrastructure/errors/http-error";
import { verifyNeonAuthToken } from "../features/auth/neon-auth.service";
import { toAuthUser } from "../features/auth/auth.serializer";
import { syncNeonUser } from "../features/auth/auth.service";
import { env } from "../config/env";

function readBearerToken(header: string | undefined): string {
  if (!header?.startsWith("Bearer ")) {
    throw new HttpError(
      401,
      "Please sign in to continue.",
      "UNAUTHENTICATED",
    );
  }

  const token = header.slice("Bearer ".length).trim();

  if (!token || token.length > 16_384) {
    throw new HttpError(
      401,
      "Please sign in to continue.",
      "UNAUTHENTICATED",
    );
  }

  return token;
}

/**
 * Authenticates a request with the JWT returned by Neon Managed Better Auth
 * and attaches the linked Alyph account to the request. Every owned resource
 * (brands, social accounts, posts, analytics) is scoped to `req.user.id`.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = readBearerToken(req.headers.authorization);
    const claims = await verifyNeonAuthToken(token);
    const user = await syncNeonUser(claims);

    req.user = await toAuthUser(user);
    next();
  } catch (error) {
    next(error);
  }
};

/** Admin-only routes. Must run after `requireAuth`. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (
    !req.user ||
    !env.ADMIN_EMAILS.includes(req.user.email.toLowerCase())
  ) {
    next(
      new HttpError(
        403,
        "Administrator access is required.",
        "ADMIN_ACCESS_REQUIRED",
      ),
    );
    return;
  }

  next();
};
