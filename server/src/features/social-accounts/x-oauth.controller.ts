import type { RequestHandler } from "express";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { completeXAuthorization } from "./x-oauth.service";

const log = logger.child({ module: "x-oauth-callback" });

function accountsRedirect(params: Record<string, string>): string {
  const origin = env.WEB_ORIGIN.split(",")[0];
  const url = new URL("/dashboard/accounts", origin);

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  return url.toString();
}

function callbackReason(error: unknown): string {
  if (error instanceof HttpError) {
    if (error.code === "X_ACCOUNT_LINKED_ELSEWHERE") {
      return "already_connected";
    }

    if (error.code === "INVALID_OAUTH_STATE") {
      return "invalid_state";
    }

    if (error.code === "X_AUTHORIZATION_DENIED") {
      return "denied";
    }

    if (error.code === "X_NOT_CONFIGURED") {
      return "not_configured";
    }

    if (error.code === "X_CLIENT_CREDENTIALS_REJECTED") {
      return "credentials_rejected";
    }
  }

  return "authorization_failed";
}

export const xOAuthCallback: RequestHandler = async (req, res) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  const params = new URL(req.originalUrl, "http://localhost").searchParams;

  try {
    const account = await completeXAuthorization(params);
    log.info("X account connected", {
      xUserId: account.xUserId,
      username: account.username,
    });
    res.redirect(302, accountsRedirect({ x: "connected" }));
  } catch (error) {
    const reason = callbackReason(error);

    log.warn("X OAuth callback was rejected", {
      requestId:
        typeof res.locals.requestId === "string"
          ? res.locals.requestId
          : undefined,
      reason,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    res.redirect(302, accountsRedirect({ x: "error", reason }));
  }
};
