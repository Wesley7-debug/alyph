import { createHash, randomBytes } from "node:crypto";
import type { OAuthSession } from "@atproto/oauth-client-node";
import type {
  BlueskyConnectResponse,
  BlueskyConnectionStatus,
} from "@alyph/shared";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { assertBillingLimit } from "../billing/billing.service";
import { logger } from "../../infrastructure/logging/logger";
import { prisma } from "../../infrastructure/database/prisma";
import { getBlueskyOAuthClient } from "../../integrations/social-platforms/providers/bluesky/oauth-client";
import {
  BlueskyAccountLinkConflictError,
  blueskyOAuthContext,
} from "../../integrations/social-platforms/providers/bluesky/oauth-context";
import { blueskyStateStore } from "../../integrations/social-platforms/providers/bluesky/oauth-stores";
import { toBlueskyConnectionStatus } from "./social-accounts.serializer";

const PLATFORM = "bluesky";
const STATE_TTL_MS = 10 * 60 * 1000;
const log = logger.child({ module: "bluesky-oauth-service" });

function hashState(state: string): string {
  return createHash("sha256").update(state).digest("hex");
}

async function discardState(stateHash: string): Promise<void> {
  await prisma.oAuthState.deleteMany({ where: { stateHash } });
}

async function discardSession(session: OAuthSession): Promise<void> {
  try {
    await session.signOut();
  } catch (error) {
    log.warn("Could not revoke a Bluesky session during cleanup", {
      did: session.did,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  await prisma.oAuthSession.deleteMany({ where: { did: session.did } });
}

async function resolveHandle(
  session: OAuthSession,
  identifier: string,
): Promise<string> {
  try {
    const client = await getBlueskyOAuthClient();
    const identity = await client.identityResolver.resolve(session.did);

    if (identity.handle && identity.handle !== "handle.invalid") {
      return identity.handle;
    }
  } catch (error) {
    log.warn("Could not resolve the Bluesky handle after authorization", {
      did: session.did,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  return identifier.startsWith("did:") ? session.did : identifier;
}

export async function createBlueskyAuthorization(
  userId: string,
  identifier: string,
): Promise<BlueskyConnectResponse> {
  // This value is returned inside the SDK flow state as `appState`; the SDK
  // generates the actual `state` nonce used for the store key and redirect.
  const appState = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const client = await getBlueskyOAuthClient();

  try {
    const identity = await client.identityResolver.resolve(identifier);
    const linked = await prisma.socialAccount.findUnique({
      where: {
        platform_did: {
          platform: PLATFORM,
          did: identity.did,
        },
      },
      select: { userId: true },
    });

    if (linked && linked.userId !== userId) {
      throw new HttpError(
        409,
        "This Bluesky account is already connected to another Alyph account.",
        "BLUESKY_ALREADY_CONNECTED",
      );
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;

    log.debug("Could not preflight the Bluesky identifier", {
      userId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  // Drop expired flows and any older flow this user started. The SDK creates
  // the replacement row from inside the async context during `authorize()`.
  await prisma.oAuthState.deleteMany({
    where: {
      OR: [
        { userId, platform: PLATFORM },
        { expiresAt: { lt: new Date() } },
      ],
    },
  });

  try {
    const authorizationUrl = await blueskyOAuthContext.run(
      { userId, identifier },
      () =>
        client.authorize(identifier, {
          state: appState,
          scope: env.BSKY_OAUTH_SCOPE,
        }),
    );

    return {
      authorizationUrl: authorizationUrl.toString(),
      expiresAt: expiresAt.toISOString(),
    };
  } catch (error) {
    await prisma.oAuthState.deleteMany({
      where: { userId, platform: PLATFORM },
    });

    log.warn("Could not start Bluesky authorization", {
      userId,
      errorName: error instanceof Error ? error.name : "UnknownError",
      // Keep enough detail to distinguish an invalid handle from PDS/OAuth
      // discovery or network failures, while not writing the identifier or
      // query-bearing URLs to logs.
      errorMessage:
        error instanceof Error
          ? error.message
              .replaceAll(identifier, "[identifier]")
              .replace(/https?:\/\/[^\s)]+/gi, "[url]")
              .slice(0, 240)
          : "Unknown error while resolving the Bluesky authorization server.",
    });

    throw new HttpError(
      400,
      "Bluesky couldn't start authorization. Check the handle; if it is correct, the server log has details about the connection failure.",
      "BLUESKY_AUTHORIZATION_START_FAILED",
    );
  }
}

export async function completeBlueskyAuthorization(
  params: URLSearchParams,
): Promise<{ did: string; handle: string }> {
  // The PDS returns the SDK-generated `state` nonce, not the Alyph app state.
  // The SDK stored both the PKCE/DPoP payload and our app state in the
  // OAuthState row keyed by that nonce, and that row also carries the user.
  const sdkState = params.get("state");

  if (!sdkState) {
    throw new HttpError(
      400,
      "Bluesky authorization state is missing.",
      "INVALID_OAUTH_STATE",
    );
  }

  const flowState = await blueskyStateStore.get(sdkState);
  const appState = flowState?.appState;

  if (!appState) {
    await blueskyStateStore.del(sdkState);
    throw new HttpError(
      400,
      "Bluesky authorization state is invalid or expired. Start again.",
      "INVALID_OAUTH_STATE",
    );
  }

  const stateHash = hashState(sdkState);
  const stateRow = await prisma.oAuthState.findUnique({
    where: { stateHash },
  });

  if (
    !stateRow ||
    stateRow.platform !== PLATFORM ||
    !stateRow.userId ||
    stateRow.expiresAt.getTime() <= Date.now()
  ) {
    await discardState(stateHash);
    throw new HttpError(
      400,
      "Bluesky authorization state is invalid or expired. Start again.",
      "INVALID_OAUTH_STATE",
    );
  }

  const client = await getBlueskyOAuthClient();
  let session: OAuthSession;

  try {
    const result = await blueskyOAuthContext.run(
      { userId: stateRow.userId, identifier: stateRow.identifier },
      () => client.callback(params),
    );

    if (!result.state || result.state !== appState) {
      throw new Error("OAuth state mismatch");
    }

    session = result.session;
  } catch (error) {
    await Promise.allSettled([
      discardState(stateHash),
      blueskyStateStore.del(sdkState),
    ]);

    log.warn("Bluesky OAuth callback failed", {
      userId: stateRow.userId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    if (error instanceof BlueskyAccountLinkConflictError) {
      throw new HttpError(
        409,
        error.message,
        "BLUESKY_ALREADY_CONNECTED",
      );
    }

    throw new HttpError(
      400,
      "Bluesky authorization could not be completed. Start again.",
      "BLUESKY_AUTHORIZATION_FAILED",
    );
  }

  try {
    const tokenInfo = await session.getTokenInfo();
    const handle = await resolveHandle(session, stateRow.identifier ?? session.did);
    const pdsUrl = new URL(session.serverMetadata.issuer).origin;
    const existingForUser = await prisma.socialAccount.findUnique({
      where: {
        userId_platform: {
          userId: stateRow.userId,
          platform: PLATFORM,
        },
      },
    });
    if (!existingForUser) {
      const connectedCount = await prisma.socialAccount.count({ where: { userId: stateRow.userId } });
      await assertBillingLimit(stateRow.userId, "socialAccounts", connectedCount);
    }

    const account = await prisma.$transaction(async (tx) => {
      const existingForDid = await tx.socialAccount.findUnique({
        where: {
          platform_did: {
            platform: PLATFORM,
            did: session.did,
          },
        },
      });

      if (existingForDid && existingForDid.userId !== stateRow.userId) {
        throw new HttpError(
          409,
          "This Bluesky account is already connected to another Alyph account.",
          "BLUESKY_ALREADY_CONNECTED",
        );
      }

      if (existingForUser && existingForUser.did !== session.did) {
        await tx.oAuthSession.deleteMany({
          where: { did: existingForUser.did },
        });
      }

      const saved = await tx.socialAccount.upsert({
        where: {
          userId_platform: {
            userId: stateRow.userId,
            platform: PLATFORM,
          },
        },
        create: {
          userId: stateRow.userId,
          platform: PLATFORM,
          did: session.did,
          handle,
          pdsUrl,
          scope: tokenInfo.scope,
          status: "CONNECTED",
          tokenExpiresAt: tokenInfo.expiresAt ?? null,
        },
        update: {
          did: session.did,
          handle,
          pdsUrl,
          scope: tokenInfo.scope,
          status: "CONNECTED",
          tokenExpiresAt: tokenInfo.expiresAt ?? null,
          connectedAt: new Date(),
          // Reconnecting the same account keeps the user's choices, but a
          // different account must start with every permission off.
          ...(existingForUser && existingForUser.did !== session.did
            ? {
                allowPublishing: false,
                allowComments: false,
                allowAnalytics: false,
                permissionsUpdatedAt: null,
              }
            : {}),
        },
      });

      await tx.oAuthState.deleteMany({ where: { stateHash } });
      return saved;
    });

    if (existingForUser && existingForUser.did !== session.did) {
      void client.revoke(existingForUser.did).catch((error: unknown) => {
        log.warn("Could not revoke the previous Bluesky connection", {
          did: existingForUser.did,
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      });
    }

    return { did: account.did, handle: account.handle };
  } catch (error) {
    await discardSession(session);
    await discardState(stateHash);

    if (error instanceof HttpError) throw error;

    log.error("Could not save the Bluesky connection", {
      userId: stateRow.userId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    throw new HttpError(
      500,
      "Bluesky authorized the connection, but Alyph could not save it. Try again.",
      "BLUESKY_CONNECTION_SAVE_FAILED",
    );
  }
}

export async function getBlueskyConnectionStatus(
  userId: string,
): Promise<BlueskyConnectionStatus> {
  const account = await prisma.socialAccount.findUnique({
    where: {
      userId_platform: { userId, platform: PLATFORM },
    },
  });

  if (!account) {
    return toBlueskyConnectionStatus(null, false);
  }

  const session = await prisma.oAuthSession.findUnique({
    where: { did: account.did },
    select: { did: true },
  });

  if (!session && account.status === "CONNECTED") {
    const expired = await prisma.socialAccount.update({
      where: { id: account.id },
      data: { status: "EXPIRED" },
    });

    return toBlueskyConnectionStatus(expired, false);
  }

  return toBlueskyConnectionStatus(
    account,
    account.status === "CONNECTED" && Boolean(session),
  );
}

export async function disconnectBluesky(userId: string): Promise<void> {
  const account = await prisma.socialAccount.findUnique({
    where: {
      userId_platform: { userId, platform: PLATFORM },
    },
  });

  if (!account) return;

  const client = await getBlueskyOAuthClient();

  try {
    await client.revoke(account.did);
  } catch (error) {
    log.warn("Could not revoke the Bluesky session remotely", {
      did: account.did,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  await prisma.$transaction([
    prisma.oAuthSession.deleteMany({ where: { did: account.did } }),
    prisma.socialAccount.deleteMany({ where: { id: account.id } }),
    prisma.oAuthState.deleteMany({
      where: { userId, platform: PLATFORM },
    }),
  ]);
}
