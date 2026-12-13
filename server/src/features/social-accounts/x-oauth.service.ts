import { createHash, randomBytes } from "node:crypto";
import type { SocialAccount } from "@prisma/client";
import type {
  SocialAccountStatus,
  XAccount,
  XConnectionStatus,
  XConnectResponse,
} from "@alyph/shared";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { assertBillingLimit } from "../billing/billing.service";
import { assertPlatformAccess } from "../billing/platform-access";
import { logger } from "../../infrastructure/logging/logger";
import { hasAnyScope } from "../../infrastructure/security/oauth-scopes";
import { prisma } from "../../infrastructure/database/prisma";
import { decryptJson, encryptJson } from "../../infrastructure/security/token-crypto";
import { toSocialAccountPermissions } from "./social-accounts.serializer";

const PLATFORM = "x";
const STATE_TTL_MS = 10 * 60 * 1000;
const REFRESH_SKEW_MS = 60 * 1000;
const AUTHORIZATION_ENDPOINT = "https://x.com/i/oauth2/authorize";
const TOKEN_ENDPOINT = "https://api.x.com/2/oauth2/token";
const REVOKE_ENDPOINT = "https://api.x.com/2/oauth2/revoke";
const USERS_ME_ENDPOINT = "https://api.x.com/2/users/me";
const X_REQUEST_TIMEOUT_MS = 12_000;
const log = logger.child({ module: "x-oauth-service" });

interface XFlowState {
  verifier: string;
  redirectUri: string;
}

type XClientAuthMode = "confidential" | "public";

interface XTokenSession {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scope: string;
  tokenType: string;
  clientAuth: XClientAuthMode;
}

export interface XAccessToken {
  account: SocialAccount;
  accessToken: string;
  scope: string;
  expiresAt: string | null;
}

interface XTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface XUserResponse {
  data?: {
    id: string;
    name: string;
    username: string;
    profile_image_url?: string;
  };
  errors?: Array<{ message?: string }>;
}

interface XConfig {
  clientId: string;
  clientSecret: string | null;
  redirectUri: string;
  scope: string;
}

function hashState(state: string): string {
  return createHash("sha256").update(state).digest("hex");
}

function base64Url(value: Buffer): string {
  return value.toString("base64url");
}

function config(): XConfig {
  if (
    !env.X_CLIENT_ID ||
    !env.X_OAUTH_REDIRECT_URI
  ) {
    throw new HttpError(
      503,
      "X sign-in isn't available right now. Please try again later.",
      "X_NOT_CONFIGURED",
    );
  }

  return {
    clientId: env.X_CLIENT_ID,
    clientSecret: env.X_CLIENT_SECRET,
    redirectUri: env.X_OAUTH_REDIRECT_URI,
    scope: env.X_OAUTH_SCOPE,
  };
}

function basicAuthorization(configValue: XConfig): string {
  return `Basic ${Buffer.from(
    `${configValue.clientId}:${configValue.clientSecret}`,
  ).toString("base64")}`;
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    return {} as T;
  }
}

async function postTokenRequest(
  body: URLSearchParams,
  mode: XClientAuthMode,
  configValue: XConfig,
): Promise<{ response: Response; token: XTokenResponse }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const payload = new URLSearchParams(body);

  if (mode === "confidential") {
    if (!configValue.clientSecret) {
      throw new HttpError(
        503,
        "X sign-in isn't available right now. Please try again later.",
        "X_NOT_CONFIGURED",
      );
    }
    headers.Authorization = basicAuthorization(configValue);
  } else {
    payload.set("client_id", configValue.clientId);
  }

  let response: Response;

  try {
    response = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers,
      body: payload,
      signal: AbortSignal.timeout(X_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(
      502,
      "X could not be reached. Please try again shortly.",
      "X_PROVIDER_UNAVAILABLE",
    );
  }

  return {
    response,
    token: await readJson<XTokenResponse>(response),
  };
}

function toSession(
  token: XTokenResponse,
  fallbackScope: string,
  clientAuth: XClientAuthMode,
): XTokenSession {
  return {
    accessToken: token.access_token!,
    refreshToken: token.refresh_token ?? null,
    expiresAt:
      typeof token.expires_in === "number" &&
      Number.isFinite(token.expires_in) &&
      token.expires_in >= 0
        ? new Date(Date.now() + token.expires_in * 1000).toISOString()
        : null,
    scope: token.scope ?? fallbackScope,
    tokenType: token.token_type ?? "bearer",
    clientAuth,
  };
}

function toXAccount(account: SocialAccount): XAccount {
  const status: SocialAccountStatus =
    account.status === "CONNECTED" ||
    account.status === "EXPIRED" ||
    account.status === "DISCONNECTED"
      ? account.status
      : "DISCONNECTED";

  return {
    id: account.id,
    platform: "x",
    xUserId: account.did.startsWith("x:")
      ? account.did.slice(2)
      : account.did,
    username: account.handle,
    profileUrl: account.pdsUrl,
    status,
    connectedAt: account.connectedAt.toISOString(),
    tokenExpiresAt: account.tokenExpiresAt?.toISOString() ?? null,
    permissions: toSocialAccountPermissions(account),
  };
}

function toXConnectionStatus(
  account: SocialAccount | null,
  connected: boolean,
): XConnectionStatus {
  return {
    platform: "x",
    connected,
    account: account ? toXAccount(account) : null,
  };
}

async function cleanupFlow(stateHash: string, userId?: string) {
  await prisma.oAuthState.deleteMany({
    where: userId ? { userId, platform: PLATFORM } : { stateHash },
  });
}

async function exchangeCode(
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<XTokenSession> {
  const configValue = config();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });

  let mode: XClientAuthMode = configValue.clientSecret
    ? "confidential"
    : "public";
  let { response, token } = await postTokenRequest(body, mode, configValue);

  // X apps configured as Single Page App / Native App are public clients.
  // They use PKCE without HTTP Basic, so retry without the secret if the
  // confidential-client attempt is rejected.
  if (
    (!response.ok || !token.access_token) &&
    token.error === "invalid_client"
  ) {
    if (mode === "confidential") {
      mode = "public";
      ({ response, token } = await postTokenRequest(body, mode, configValue));
    }
  }

  if (!response.ok || !token.access_token) {
    log.warn("X token exchange failed", {
      status: response.status,
      error: token.error,
      mode,
    });
    throw new HttpError(
      400,
      token.error === "invalid_client"
        ? "X rejected the OAuth client credentials. Check that the client ID and secret belong to the same X app, or remove the secret for a public app."
        : "X authorization could not be completed. Please try again.",
      token.error === "invalid_client"
        ? "X_CLIENT_CREDENTIALS_REJECTED"
        : "X_AUTHORIZATION_FAILED",
    );
  }

  log.info("X token exchange succeeded", { mode });

  return toSession(token, configValue.scope, mode);
}

async function fetchXUser(accessToken: string): Promise<{
  id: string;
  name: string;
  username: string;
  profile_image_url?: string;
}> {
  const url = new URL(USERS_ME_ENDPOINT);
  url.searchParams.set("user.fields", "name,username,profile_image_url");

  let response: Response;

  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(X_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(
      502,
      "X could not be reached. Please try again shortly.",
      "X_PROVIDER_UNAVAILABLE",
    );
  }
  const body = await readJson<XUserResponse>(response);

  if (!response.ok || !body.data?.id || !body.data.username) {
    log.warn("X profile request failed", {
      status: response.status,
      error: body.errors?.[0]?.message,
    });
    throw new HttpError(
      502,
      "X authorized the connection, but the profile could not be loaded.",
      "X_PROFILE_FAILED",
    );
  }

  return body.data;
}

async function refreshSession(
  account: SocialAccount,
  session: XTokenSession,
): Promise<XTokenSession | null> {
  if (!session.refreshToken) return null;

  const configValue = config();
  const mode: XClientAuthMode =
    session.clientAuth === "public" ? "public" : "confidential";
  const { response, token } = await postTokenRequest(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: session.refreshToken,
    }),
    mode,
    configValue,
  );

  if (!response.ok || !token.access_token) {
    log.warn("X token refresh failed", {
      status: response.status,
      error: token.error,
      mode,
    });
    return null;
  }

  const next = toSession(
    {
      ...token,
      // Refresh responses may omit the refresh token; keep the previous one.
      refresh_token: token.refresh_token ?? session.refreshToken,
    },
    session.scope,
    mode,
  );

  await prisma.$transaction([
    prisma.oAuthSession.update({
      where: { did: account.did },
      data: {
        encryptedSession: encryptJson(next, env.TOKEN_ENCRYPTION_KEY),
        tokenExpiresAt: next.expiresAt ? new Date(next.expiresAt) : null,
      },
    }),
    prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        status: "CONNECTED",
        tokenExpiresAt: next.expiresAt ? new Date(next.expiresAt) : null,
      },
    }),
  ]);

  return next;
}

async function markXSessionExpired(account: SocialAccount): Promise<void> {
  await prisma.$transaction([
    prisma.oAuthSession.deleteMany({ where: { did: account.did } }),
    prisma.socialAccount.updateMany({
      where: { id: account.id },
      data: { status: "EXPIRED" },
    }),
  ]);
}

async function resolveXAccessToken(
  userId: string,
  accountId: string | undefined,
  requiredScopes: readonly string[],
  scopeError: { message: string; code: string },
): Promise<XAccessToken> {
  const account = accountId
    ? await prisma.socialAccount.findFirst({
        where: { id: accountId, userId, platform: PLATFORM },
      })
    : await prisma.socialAccount.findUnique({
        where: {
          userId_platform: { userId, platform: PLATFORM },
        },
      });

  if (!account) {
    throw new HttpError(
      404,
      "Connect an X account first.",
      "X_NOT_CONNECTED",
    );
  }

  if (account.status !== "CONNECTED") {
    throw new HttpError(
      409,
      "Reconnect your X account to continue.",
      "X_RECONNECT_REQUIRED",
    );
  }

  const sessionRow = await prisma.oAuthSession.findUnique({
    where: { did: account.did },
  });

  if (!sessionRow) {
    await markXSessionExpired(account);
    throw new HttpError(
      409,
      "Reconnect your X account to continue.",
      "X_RECONNECT_REQUIRED",
    );
  }

  let session: XTokenSession;

  try {
    session = decryptJson<XTokenSession>(
      sessionRow.encryptedSession,
      env.TOKEN_ENCRYPTION_KEY,
    );
  } catch {
    await markXSessionExpired(account);
    log.warn("Discarded an unreadable X OAuth session", { userId });
    throw new HttpError(
      409,
      "Reconnect your X account to continue.",
      "X_RECONNECT_REQUIRED",
    );
  }

  const expiresAt = session.expiresAt
    ? new Date(session.expiresAt).getTime()
    : null;

  if (expiresAt !== null && expiresAt <= Date.now() + REFRESH_SKEW_MS) {
    const refreshed = await refreshSession(account, session);

    if (!refreshed) {
      await markXSessionExpired(account);
      throw new HttpError(
        409,
        "Reconnect your X account to continue.",
        "X_RECONNECT_REQUIRED",
      );
    }

    session = refreshed;
  }

  if (!hasAnyScope(session.scope, requiredScopes)) {
    throw new HttpError(403, scopeError.message, scopeError.code);
  }

  return {
    account,
    accessToken: session.accessToken,
    scope: session.scope,
    expiresAt: session.expiresAt,
  };
}

/**
 * Resolves a usable X access token for publishing. The helper refreshes an
 * expiring token, marks the account expired when refresh is impossible, and
 * enforces the write scope so callers cannot accidentally publish read-only.
 */
export async function getXAccessToken(
  userId: string,
  accountId?: string,
): Promise<XAccessToken> {
  return resolveXAccessToken(userId, accountId, ["tweet.write"], {
    message: "Reconnect your X account and grant permission to publish posts.",
    code: "X_WRITE_SCOPE_REQUIRED",
  });
}

/**
 * Read-only token used by social listening. X search requires the tweet.read
 * scope; the API plan must also include recent-search access.
 */
export async function getXAccessTokenForRead(
  userId: string,
  accountId?: string,
): Promise<XAccessToken> {
  return resolveXAccessToken(userId, accountId, ["tweet.read"], {
    message:
      "Reconnect your X account and grant permission to read posts for listening.",
    code: "X_READ_SCOPE_REQUIRED",
  });
}

export async function createXAuthorization(
  userId: string,
): Promise<XConnectResponse> {
  await assertPlatformAccess(userId, "x");
  const configValue = config();
  const state = base64Url(randomBytes(32));
  const verifier = base64Url(randomBytes(48));
  const challenge = base64Url(
    createHash("sha256").update(verifier).digest(),
  );
  const stateHash = hashState(state);
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const flow: XFlowState = {
    verifier,
    redirectUri: configValue.redirectUri,
  };

  await prisma.$transaction([
    prisma.oAuthState.deleteMany({
      where: { userId, platform: PLATFORM },
    }),
    prisma.oAuthState.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    }),
    prisma.oAuthState.create({
      data: {
        stateHash,
        encryptedState: encryptJson(flow, env.TOKEN_ENCRYPTION_KEY),
        userId,
        platform: PLATFORM,
        identifier: "x",
        expiresAt,
      },
    }),
  ]);

  const url = new URL(AUTHORIZATION_ENDPOINT);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", configValue.clientId);
  url.searchParams.set("redirect_uri", configValue.redirectUri);
  url.searchParams.set("scope", configValue.scope);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");

  return {
    authorizationUrl: url.toString(),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function completeXAuthorization(
  params: URLSearchParams,
): Promise<{ xUserId: string; username: string }> {
  const state = params.get("state");
  const error = params.get("error");
  const code = params.get("code");

  if (!state) {
    throw new HttpError(
      400,
      "X authorization state is missing.",
      "INVALID_OAUTH_STATE",
    );
  }

  const stateHash = hashState(state);
  const stateRow = await prisma.oAuthState.findUnique({
    where: { stateHash },
  });

  if (
    !stateRow ||
    stateRow.platform !== PLATFORM ||
    !stateRow.userId ||
    stateRow.expiresAt.getTime() <= Date.now()
  ) {
    await cleanupFlow(stateHash);
    throw new HttpError(
      400,
      "X authorization state is invalid or expired. Start again.",
      "INVALID_OAUTH_STATE",
    );
  }

  if (error) {
    await cleanupFlow(stateHash, stateRow.userId);
    throw new HttpError(
      400,
      "X authorization was denied.",
      "X_AUTHORIZATION_DENIED",
    );
  }

  if (!code) {
    await cleanupFlow(stateHash, stateRow.userId);
    throw new HttpError(
      400,
      "X authorization code is missing.",
      "X_AUTHORIZATION_FAILED",
    );
  }

  if (!stateRow.encryptedState) {
    await cleanupFlow(stateHash, stateRow.userId);
    throw new HttpError(
      400,
      "X authorization state is invalid or expired. Start again.",
      "INVALID_OAUTH_STATE",
    );
  }

  // Claim the state before making provider requests so a callback can only
  // complete once, even if the browser or an intermediary retries it.
  const [claimedState] = await prisma.$transaction([
    prisma.oAuthState.deleteMany({ where: { id: stateRow.id } }),
  ]);

  if (claimedState.count !== 1) {
    throw new HttpError(
      400,
      "X authorization state is invalid or expired. Start again.",
      "INVALID_OAUTH_STATE",
    );
  }

  let flow: XFlowState;

  try {
    flow = decryptJson<XFlowState>(
      stateRow.encryptedState,
      env.TOKEN_ENCRYPTION_KEY,
    );
  } catch {
    await cleanupFlow(stateHash, stateRow.userId);
    throw new HttpError(
      400,
      "X authorization state is invalid or expired. Start again.",
      "INVALID_OAUTH_STATE",
    );
  }

  try {
    const session = await exchangeCode(
      code,
      flow.verifier,
      flow.redirectUri,
    );
    const user = await fetchXUser(session.accessToken);
    const did = `x:${user.id}`;
    const profileUrl = `https://x.com/${user.username}`;
    const tokenExpiresAt = session.expiresAt
      ? new Date(session.expiresAt)
      : null;

    const linked = await prisma.socialAccount.findUnique({
      where: {
        platform_did: { platform: PLATFORM, did },
      },
      select: { userId: true },
    });

    if (linked && linked.userId !== stateRow.userId) {
      throw new HttpError(
        409,
        "This X account is already connected to another Alyph account.",
        "X_ACCOUNT_LINKED_ELSEWHERE",
      );
    }

    const existing = await prisma.socialAccount.findUnique({
      where: {
        userId_platform: {
          userId: stateRow.userId,
          platform: PLATFORM,
        },
      },
    });
    if (!existing) {
      const connectedCount = await prisma.socialAccount.count({ where: { userId: stateRow.userId } });
      await assertBillingLimit(stateRow.userId, "socialAccounts", connectedCount);
    }

    await prisma.$transaction([
      ...(existing && existing.did !== did
        ? [
            prisma.oAuthSession.deleteMany({
              where: { did: existing.did },
            }),
          ]
        : []),
      prisma.socialAccount.upsert({
        where: {
          userId_platform: {
            userId: stateRow.userId,
            platform: PLATFORM,
          },
        },
        create: {
          userId: stateRow.userId,
          platform: PLATFORM,
          did,
          handle: user.username,
          pdsUrl: profileUrl,
          scope: session.scope,
          status: "CONNECTED",
          tokenExpiresAt,
        },
        update: {
          did,
          handle: user.username,
          pdsUrl: profileUrl,
          scope: session.scope,
          status: "CONNECTED",
          tokenExpiresAt,
          // Reconnecting the same account keeps the user's choices, but a
          // different account must start with every permission off.
          ...(existing && existing.did !== did
            ? {
                allowPublishing: false,
                allowComments: false,
                allowAnalytics: false,
                permissionsUpdatedAt: null,
              }
            : {}),
        },
      }),
      prisma.oAuthSession.upsert({
        where: { did },
        create: {
          did,
          encryptedSession: encryptJson(
            session,
            env.TOKEN_ENCRYPTION_KEY,
          ),
          tokenExpiresAt,
        },
        update: {
          encryptedSession: encryptJson(
            session,
            env.TOKEN_ENCRYPTION_KEY,
          ),
          tokenExpiresAt,
        },
      }),
      prisma.oAuthState.deleteMany({
        where: { userId: stateRow.userId, platform: PLATFORM },
      }),
    ]);

    return { xUserId: user.id, username: user.username };
  } catch (errorValue) {
    await cleanupFlow(stateHash, stateRow.userId);

    if (errorValue instanceof HttpError) {
      throw errorValue;
    }

    log.warn("X authorization completion failed", {
      userId: stateRow.userId,
      errorName:
        errorValue instanceof Error ? errorValue.name : "UnknownError",
    });

    throw new HttpError(
      500,
      "X authorized the connection, but Alyph could not save it. Try again.",
      "X_CONNECTION_SAVE_FAILED",
    );
  }
}

export async function getXConnectionStatus(
  userId: string,
): Promise<XConnectionStatus> {
  const account = await prisma.socialAccount.findUnique({
    where: {
      userId_platform: { userId, platform: PLATFORM },
    },
  });

  if (!account) return toXConnectionStatus(null, false);

  const sessionRow = await prisma.oAuthSession.findUnique({
    where: { did: account.did },
  });

  if (!sessionRow) {
    if (account.status === "CONNECTED") {
      const expired = await prisma.socialAccount.update({
        where: { id: account.id },
        data: { status: "EXPIRED" },
      });
      return toXConnectionStatus(expired, false);
    }

    return toXConnectionStatus(account, false);
  }

  let session: XTokenSession;

  try {
    session = decryptJson<XTokenSession>(
      sessionRow.encryptedSession,
      env.TOKEN_ENCRYPTION_KEY,
    );
  } catch {
    await prisma.$transaction([
      prisma.oAuthSession.deleteMany({ where: { did: account.did } }),
      prisma.socialAccount.updateMany({
        where: { platform: PLATFORM, did: account.did },
        data: { status: "EXPIRED" },
      }),
    ]);
    log.warn("Discarded an unreadable X OAuth session", {
      userId,
    });
    return toXConnectionStatus(
      { ...account, status: "EXPIRED" },
      false,
    );
  }

  const expiresAt = session.expiresAt
    ? new Date(session.expiresAt).getTime()
    : null;

  if (expiresAt !== null && expiresAt <= Date.now() + REFRESH_SKEW_MS) {
    const refreshed = await refreshSession(account, session);

    if (!refreshed) {
      await prisma.$transaction([
        prisma.oAuthSession.deleteMany({ where: { did: account.did } }),
        prisma.socialAccount.updateMany({
          where: { id: account.id },
          data: { status: "EXPIRED" },
        }),
      ]);
      return toXConnectionStatus(
        { ...account, status: "EXPIRED" },
        false,
      );
    }

    return toXConnectionStatus(
      {
        ...account,
        status: "CONNECTED",
        tokenExpiresAt: refreshed.expiresAt
          ? new Date(refreshed.expiresAt)
          : null,
      },
      true,
    );
  }

  return toXConnectionStatus(
    account,
    account.status === "CONNECTED",
  );
}

export async function disconnectX(userId: string): Promise<void> {
  const account = await prisma.socialAccount.findUnique({
    where: {
      userId_platform: { userId, platform: PLATFORM },
    },
  });

  if (!account) return;

  const sessionRow = await prisma.oAuthSession.findUnique({
    where: { did: account.did },
  });

  if (sessionRow) {
    try {
      const configValue = config();
      const session = decryptJson<XTokenSession>(
        sessionRow.encryptedSession,
        env.TOKEN_ENCRYPTION_KEY,
      );
      const mode: XClientAuthMode =
        session.clientAuth === "public" ? "public" : "confidential";
      const headers: Record<string, string> = {
        "Content-Type": "application/x-www-form-urlencoded",
      };
      const body = new URLSearchParams({
        token: session.accessToken,
        token_type_hint: "access_token",
      });

      if (mode === "confidential") {
        headers.Authorization = basicAuthorization(configValue);
      } else {
        body.set("client_id", configValue.clientId);
      }

      await fetch(REVOKE_ENDPOINT, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(X_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      log.warn("Could not revoke the X token remotely", {
        userId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }

  await prisma.$transaction([
    prisma.oAuthSession.deleteMany({ where: { did: account.did } }),
    prisma.socialAccount.deleteMany({ where: { id: account.id } }),
    prisma.oAuthState.deleteMany({
      where: { userId, platform: PLATFORM },
    }),
  ]);
}
