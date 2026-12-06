import { createHash } from "node:crypto";
import type {
  NodeSavedSession,
  NodeSavedSessionStore,
  NodeSavedState,
  NodeSavedStateStore,
} from "@atproto/oauth-client-node";
import { env } from "../../../../config/env";
import { logger } from "../../../../infrastructure/logging/logger";
import { prisma } from "../../../../infrastructure/database/prisma";
import { decryptJson, encryptJson } from "../../../../infrastructure/security/token-crypto";
import {
  BlueskyAccountLinkConflictError,
  blueskyOAuthContext,
} from "./oauth-context";

const FLOW_STATE_TTL_MS = 10 * 60 * 1000;
const log = logger.child({ module: "bluesky-oauth-store" });

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function tokenExpiry(session: NodeSavedSession): Date | null {
  const raw = session.tokenSet.expires_at;

  if (!raw) return null;

  const expiresAt = new Date(raw);
  return Number.isNaN(expiresAt.getTime()) ? null : expiresAt;
}

/**
 * Persists the SDK's short-lived PKCE/DPoP state. The row is keyed by a hash
 * of the state parameter and the payload itself is encrypted.
 */
export const blueskyStateStore: NodeSavedStateStore = {
  async get(key) {
    const keyHash = hashKey(key);
    const row = await prisma.oAuthState.findUnique({ where: { stateHash: keyHash } });

    if (!row?.encryptedState) return undefined;

    if (row.expiresAt.getTime() <= Date.now()) {
      await prisma.oAuthState.deleteMany({ where: { stateHash: keyHash } });
      return undefined;
    }

    try {
      return decryptJson<NodeSavedState>(
        row.encryptedState,
        env.TOKEN_ENCRYPTION_KEY,
      );
    } catch {
      await prisma.oAuthState.deleteMany({ where: { stateHash: keyHash } });
      log.warn("Discarded an unreadable Bluesky OAuth flow state");
      return undefined;
    }
  },

  async set(key, value) {
    // The SDK generates its own `state` nonce and uses it as the store key.
    // The Alyph app state is carried inside the payload (`value.appState`), so
    // bind the row to the initiating user through the async context instead of
    // expecting the route to pre-create a row for the SDK's unknown key.
    const context = blueskyOAuthContext.getStore();

    if (!context?.userId) {
      throw new Error("Bluesky OAuth state was set outside a user flow");
    }

    const keyHash = hashKey(key);
    const encryptedState = encryptJson(value, env.TOKEN_ENCRYPTION_KEY);
    const expiresAt = new Date(Date.now() + FLOW_STATE_TTL_MS);

    await prisma.$transaction([
      prisma.oAuthState.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      }),
      prisma.oAuthState.upsert({
        where: { stateHash: keyHash },
        create: {
          stateHash: keyHash,
          encryptedState,
          userId: context.userId,
          platform: "bluesky",
          identifier: context.identifier ?? "bluesky",
          expiresAt,
        },
        update: { encryptedState, expiresAt },
      }),
    ]);
  },

  async del(key) {
    // The SDK calls `del` once it has read the flow, so the row is single-use.
    await prisma.oAuthState.deleteMany({
      where: { stateHash: hashKey(key) },
    });
  },
};

/**
 * Persists the SDK session, including access/refresh tokens and DPoP key
 * material, as a single encrypted payload. The SDK calls `set` again whenever
 * it refreshes a token.
 */
export const blueskySessionStore: NodeSavedSessionStore = {
  async get(key) {
    const row = await prisma.oAuthSession.findUnique({
      where: { did: key },
    });

    if (!row) return undefined;

    try {
      return decryptJson<NodeSavedSession>(
        row.encryptedSession,
        env.TOKEN_ENCRYPTION_KEY,
      );
    } catch {
      await prisma.$transaction([
        prisma.oAuthSession.deleteMany({ where: { did: key } }),
        prisma.socialAccount.updateMany({
          where: { platform: "bluesky", did: key },
          data: { status: "EXPIRED" },
        }),
      ]);
      log.warn("Discarded an unreadable Bluesky OAuth session", { did: key });
      return undefined;
    }
  },

  async set(key, value) {
    const linkingUserId = blueskyOAuthContext.getStore()?.userId;

    if (linkingUserId) {
      const linkedAccount = await prisma.socialAccount.findUnique({
        where: {
          platform_did: {
            platform: "bluesky",
            did: key,
          },
        },
        select: { userId: true },
      });

      if (linkedAccount && linkedAccount.userId !== linkingUserId) {
        throw new BlueskyAccountLinkConflictError();
      }
    }

    const encryptedSession = encryptJson(value, env.TOKEN_ENCRYPTION_KEY);
    const tokenExpiresAt = tokenExpiry(value);

    await prisma.$transaction([
      prisma.oAuthSession.upsert({
        where: { did: key },
        create: { did: key, encryptedSession, tokenExpiresAt },
        update: { encryptedSession, tokenExpiresAt },
      }),
      prisma.socialAccount.updateMany({
        where: { platform: "bluesky", did: key },
        data: { tokenExpiresAt },
      }),
    ]);
  },

  async del(key) {
    const linkingUserId = blueskyOAuthContext.getStore()?.userId;

    if (linkingUserId) {
      const linkedAccount = await prisma.socialAccount.findUnique({
        where: {
          platform_did: {
            platform: "bluesky",
            did: key,
          },
        },
        select: { userId: true },
      });

      if (linkedAccount && linkedAccount.userId !== linkingUserId) {
        return;
      }
    }

    await prisma.$transaction([
      prisma.oAuthSession.deleteMany({ where: { did: key } }),
      prisma.socialAccount.updateMany({
        where: { platform: "bluesky", did: key },
        data: { status: "EXPIRED" },
      }),
    ]);
  },
};
