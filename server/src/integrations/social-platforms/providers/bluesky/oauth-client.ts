import {
  buildAtprotoLoopbackClientMetadata,
  NodeOAuthClient,
  requestLocalLock,
  type AtprotoOAuthScope,
  type OAuthClientMetadataInput,
} from "@atproto/oauth-client-node";
import { env } from "../../../../config/env";
import { logger } from "../../../../infrastructure/logging/logger";
import { prisma } from "../../../../infrastructure/database/prisma";
import { blueskyOAuthContext } from "./oauth-context";
import {
  blueskySessionStore,
  blueskyStateStore,
} from "./oauth-stores";

const log = logger.child({ module: "bluesky-oauth" });

let clientPromise: Promise<NodeOAuthClient> | null = null;

function isLoopbackRedirect(uri: string): boolean {
  try {
    const url = new URL(uri);

    return (
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Development keeps the AT Protocol loopback client: the browser hands the
 * code back to this machine, so no public metadata is needed.
 *
 * Production sets a public HTTPS callback instead, which makes Alyph a
 * discoverable client. Bluesky fetches this document from `client_id`, so that
 * URL must be public, must serve exactly this JSON, and must match the
 * callback origin. Without this the consent screen sends the browser to
 * `http://127.0.0.1`, which is the user's own machine rather than the API.
 */
function buildClientMetadata(): OAuthClientMetadataInput {
  const scope = env.BSKY_OAUTH_SCOPE as AtprotoOAuthScope;
  const redirectUri = env.BSKY_OAUTH_REDIRECT_URI;

  if (isLoopbackRedirect(redirectUri)) {
    return buildAtprotoLoopbackClientMetadata({
      scope,
      redirect_uris: [redirectUri],
    });
  }

  const clientId =
    env.BSKY_OAUTH_CLIENT_METADATA_URL ||
    `${new URL(redirectUri).origin}/api/oauth/bluesky/client-metadata.json`;

  return {
    client_id: clientId,
    client_name: "Alyph",
    redirect_uris: [redirectUri],
    response_types: ["code"],
    grant_types: ["authorization_code", "refresh_token"],
    scope,
    // A public client: there is no client secret to keep safe on Render, and
    // PKCE, DPoP and PAR still protect the flow.
    token_endpoint_auth_method: "none",
    application_type: "web",
    subject_type: "public",
    dpop_bound_access_tokens: true,
  };
}

function createClient(): NodeOAuthClient {
  return new NodeOAuthClient({
    clientMetadata: buildClientMetadata(),
    stateStore: blueskyStateStore,
    sessionStore: blueskySessionStore,
    requestLock: requestLocalLock,
    onSessionDeleted: (did) => {
      const linkingUserId = blueskyOAuthContext.getStore()?.userId;

      void prisma.socialAccount
        .updateMany({
          where: {
            platform: "bluesky",
            did,
            ...(linkingUserId ? { userId: linkingUserId } : {}),
          },
          data: { status: "EXPIRED" },
        })
        .catch((error: unknown) => {
          log.warn("Could not mark a Bluesky connection as expired", {
            did,
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
        });
    },
  });
}

/**
 * One shared OAuth client for the process. The SDK handles PKCE, DPoP, PAR,
 * state validation and transparent access-token refresh.
 */
export function getBlueskyOAuthClient(): Promise<NodeOAuthClient> {
  clientPromise ??= Promise.resolve().then(createClient).catch((error) => {
    clientPromise = null;
    throw error;
  });

  return clientPromise;
}
