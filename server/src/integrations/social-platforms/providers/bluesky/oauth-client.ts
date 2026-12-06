import {
  buildAtprotoLoopbackClientMetadata,
  NodeOAuthClient,
  requestLocalLock,
  type AtprotoOAuthScope,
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

function createClient(): NodeOAuthClient {
  return new NodeOAuthClient({
    clientMetadata: buildAtprotoLoopbackClientMetadata({
      scope: env.BSKY_OAUTH_SCOPE as AtprotoOAuthScope,
      redirect_uris: [env.BSKY_OAUTH_REDIRECT_URI],
    }),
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
