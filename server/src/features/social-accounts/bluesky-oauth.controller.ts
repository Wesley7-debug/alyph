import type { RequestHandler } from "express";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { getBlueskyOAuthClient } from "../../integrations/social-platforms/providers/bluesky/oauth-client";
import { completeBlueskyAuthorization } from "./bluesky-oauth.service";

const log = logger.child({ module: "bluesky-oauth-callback" });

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
    if (error.code === "BLUESKY_ALREADY_CONNECTED") {
      return "already_connected";
    }

    if (error.code === "INVALID_OAUTH_STATE") {
      return "invalid_state";
    }
  }

  return "authorization_failed";
}

export const getBlueskyClientMetadata: RequestHandler = async (_req, res) => {
  const client = await getBlueskyOAuthClient();
  res.setHeader("Cache-Control", "public, max-age=300");
  res.json(client.clientMetadata);
};

export const getBlueskyJwks: RequestHandler = async (_req, res) => {
  const client = await getBlueskyOAuthClient();
  res.setHeader("Cache-Control", "public, max-age=300");
  res.json(client.jwks);
};

export const blueskyOAuthCallback: RequestHandler = async (req, res) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  const params = new URL(req.originalUrl, "http://localhost").searchParams;

  try {
    const account = await completeBlueskyAuthorization(params);
    log.info("Bluesky account connected", {
      did: account.did,
      handle: account.handle,
    });
    res.redirect(302, accountsRedirect({ bluesky: "connected" }));
  } catch (error) {
    const reason = callbackReason(error);

    log.warn("Bluesky OAuth callback was rejected", {
      requestId:
        typeof res.locals.requestId === "string"
          ? res.locals.requestId
          : undefined,
      reason,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    res.redirect(302, accountsRedirect({ bluesky: "error", reason }));
  }
};
