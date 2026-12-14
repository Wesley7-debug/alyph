import "dotenv/config";
import { decodeEncryptionKey } from "../infrastructure/security/token-crypto";

const nodeEnv = process.env.NODE_ENV ?? "development";

if (!["development", "test", "production"].includes(nodeEnv)) {
  console.error("NODE_ENV must be development, test, or production.");
  process.exit(1);
}

const port = Number(process.env.PORT ?? 4000);

if (!Number.isInteger(port) || port <= 0) {
  console.error("PORT must be a positive integer.");
  process.exit(1);
}

const isProd = nodeEnv === "production";
const polarServer = process.env.POLAR_SERVER?.trim() || "sandbox";

if (polarServer !== "sandbox" && polarServer !== "production") {
  console.error("POLAR_SERVER must be sandbox or production.");
  process.exit(1);
}

// Keep local development private; production containers can override the host.
const host =
  process.env.HOST?.trim() || (isProd ? "0.0.0.0" : "127.0.0.1");

if (/[\r\n\u0000-\u001f]/.test(host)) {
  console.error("HOST contains invalid characters.");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  console.error(
    "DATABASE_URL must be set to your Neon PostgreSQL connection string.",
  );
  process.exit(1);
}

const awsRegion = process.env.AWS_REGION?.trim();
const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
const avatarS3Bucket = process.env.AVATAR_S3_BUCKET?.trim() || "alyph-bucket";
const contentS3Bucket =
  process.env.CONTENT_S3_BUCKET?.trim() || avatarS3Bucket;

/**
 * Managed Better Auth base URL from the Neon Console. The JWT issuer and
 * audience are the origin of this URL, not the full `/neondb/auth` path.
 */
const neonAuthBaseUrl = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, "");

if (!neonAuthBaseUrl) {
  console.error(
    "NEON_AUTH_BASE_URL must be set to your Neon Auth base URL.",
  );
  process.exit(1);
}

let neonAuthUrl: URL;

try {
  neonAuthUrl = new URL(neonAuthBaseUrl);
} catch {
  console.error("NEON_AUTH_BASE_URL must be a valid URL.");
  process.exit(1);
}

if (
  neonAuthUrl.protocol !== "https:" &&
  !(nodeEnv !== "production" && neonAuthUrl.protocol === "http:")
) {
  console.error("NEON_AUTH_BASE_URL must use HTTPS.");
  process.exit(1);
}

const neonAuthIssuer = neonAuthUrl.origin;
const neonAuthJwksUrl =
  process.env.NEON_AUTH_JWKS_URL?.trim() ||
  `${neonAuthBaseUrl}/.well-known/jwks.json`;

try {
  const jwksUrl = new URL(neonAuthJwksUrl);

  if (
    jwksUrl.protocol !== "https:" &&
    !(nodeEnv !== "production" && jwksUrl.protocol === "http:")
  ) {
    console.error("NEON_AUTH_JWKS_URL must use HTTPS in production.");
    process.exit(1);
  }
} catch {
  console.error("NEON_AUTH_JWKS_URL must be a valid URL.");
  process.exit(1);
}

const logLevels = ["debug", "info", "warn", "error"] as const;
const logLevel = (
  process.env.LOG_LEVEL ?? (isProd ? "info" : "debug")
).toLowerCase();

if (!logLevels.includes(logLevel as (typeof logLevels)[number])) {
  console.error("LOG_LEVEL must be debug, info, warn, or error.");
  process.exit(1);
}

const webOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (webOrigins.length === 0) {
  console.error("WEB_ORIGIN must contain at least one browser origin.");
  process.exit(1);
}

for (const origin of webOrigins) {
  try {
    const url = new URL(origin);
    const isLocalHttp =
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

    if (
      url.origin !== origin ||
      (url.protocol !== "https:" && !(nodeEnv !== "production" && isLocalHttp))
    ) {
      throw new Error("invalid origin");
    }
  } catch {
    console.error("WEB_ORIGIN entries must be valid origins (HTTPS in production).");
    process.exit(1);
  }
}

const tokenEncryptionKeyValue = process.env.TOKEN_ENCRYPTION_KEY?.trim();

if (!tokenEncryptionKeyValue) {
  console.error(
    "TOKEN_ENCRYPTION_KEY must be set to a base64-encoded 32-byte key.",
  );
  process.exit(1);
}

let tokenEncryptionKey: Buffer;

try {
  tokenEncryptionKey = decodeEncryptionKey(tokenEncryptionKeyValue);
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : "TOKEN_ENCRYPTION_KEY is invalid.",
  );
  process.exit(1);
}

const blueskyOAuthScope =
  process.env.BSKY_OAUTH_SCOPE?.trim() || "atproto transition:generic";

if (
  blueskyOAuthScope.length > 250 ||
  /[\r\n\u0000-\u001f]/.test(blueskyOAuthScope)
) {
  console.error("BSKY_OAUTH_SCOPE contains invalid characters.");
  process.exit(1);
}

// Loopback is the AT Protocol development client: after consent the browser
// hands the code back to this machine, so it only works while the API is the
// browser's own machine. Production sets a public HTTPS callback instead, which
// turns the client into a discoverable web client (see oauth-client.ts).
const blueskyRenderHostname = process.env.RENDER_EXTERNAL_HOSTNAME?.trim();
const blueskyOAuthRedirectUri =
  process.env.BSKY_OAUTH_REDIRECT_URI?.trim() ||
  // Render publishes this for web services, which is exactly the origin the
  // browser must come back to after Bluesky consent.
  (blueskyRenderHostname
    ? `https://${blueskyRenderHostname}/api/oauth/bluesky/callback`
    : `http://127.0.0.1:${port}/api/oauth/bluesky/callback`);
const blueskyOAuthMetadataUrl =
  process.env.BSKY_OAUTH_CLIENT_METADATA_URL?.trim() || null;

function isLoopbackUrl(url: URL): boolean {
  return (
    url.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
  );
}

function assertOAuthUrl(name: string, value: string): void {
  try {
    const url = new URL(value);

    // Anything but a loopback callback must be HTTPS.
    if (!isLoopbackUrl(url) && url.protocol !== "https:") {
      throw new Error("insecure");
    }
    if (isLoopbackUrl(url) && url.protocol !== "http:") {
      throw new Error("loopback must be http");
    }
  } catch {
    console.error(
      `${name} must be an absolute URL: HTTPS, or http://127.0.0.1 for a local callback.`,
    );
    process.exit(1);
  }
}

assertOAuthUrl("BSKY_OAUTH_REDIRECT_URI", blueskyOAuthRedirectUri);
if (blueskyOAuthMetadataUrl) {
  assertOAuthUrl("BSKY_OAUTH_CLIENT_METADATA_URL", blueskyOAuthMetadataUrl);
}

const xClientId = process.env.X_CLIENT_ID?.trim() || null;
const xClientSecret = process.env.X_CLIENT_SECRET?.trim() || null;
const xOauthRedirectUri =
  process.env.X_OAUTH_REDIRECT_URI?.trim() || null;
const xOauthScope =
  process.env.X_OAUTH_SCOPE?.trim() ||
  "tweet.read tweet.write media.write users.read offline.access";

if (xClientSecret && !xClientId) {
  console.error("X_CLIENT_ID must be set when X_CLIENT_SECRET is set.");
  process.exit(1);
}

if (xOauthRedirectUri) {
  try {
    const url = new URL(xOauthRedirectUri);

    if (url.protocol !== "https:") {
      console.error("X_OAUTH_REDIRECT_URI must use HTTPS.");
      process.exit(1);
    }
  } catch {
    console.error("X_OAUTH_REDIRECT_URI must be a valid HTTPS URL.");
    process.exit(1);
  }
}

if (
  xOauthScope.length > 250 ||
  /[\r\n\u0000-\u001f]/.test(xOauthScope)
) {
  console.error("X_OAUTH_SCOPE contains invalid characters.");
  process.exit(1);
}

function readIntegerEnv(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) {
    console.error(`${name} must be an integer between ${min} and ${max}.`);
    process.exit(1);
  }
  return value;
}

// X bills per request and per returned post, so it gets a deliberately slower
// and smaller schedule than the free platforms. The defaults are sized for a
// small single-brand pilot at roughly $5/month of X credits, including author
// expansion and a couple of posts per week. Raise them only with a budget.
const xProOnly = readBooleanEnv("X_PRO_ONLY", true);
const xListeningIntervalMinutes = readIntegerEnv(
  "X_LISTENING_INTERVAL_MINUTES",
  2 * 24 * 60,
  15,
  30 * 24 * 60,
);
const xListeningMaxResults = readIntegerEnv(
  "X_LISTENING_MAX_RESULTS",
  10,
  10,
  100,
);
const xListeningMaxKeywords = readIntegerEnv(
  "X_LISTENING_MAX_KEYWORDS",
  1,
  1,
  20,
);
const xObserveIntervalMinutes = readIntegerEnv(
  "X_OBSERVE_INTERVAL_MINUTES",
  2 * 24 * 60,
  15,
  30 * 24 * 60,
);
const xObserveMaxMentions = readIntegerEnv(
  "X_OBSERVE_MAX_MENTIONS",
  5,
  5,
  100,
);
const xObserveMaxPosts = readIntegerEnv(
  "X_OBSERVE_MAX_POSTS",
  5,
  1,
  100,
);
const xMetricsMaxPosts = readIntegerEnv(
  "X_METRICS_MAX_POSTS",
  5,
  1,
  100,
);

const publishWorkerEnabledRaw = (
  process.env.PUBLISH_WORKER_ENABLED ?? "true"
)
  .trim()
  .toLowerCase();

if (
  publishWorkerEnabledRaw !== "true" &&
  publishWorkerEnabledRaw !== "false"
) {
  console.error("PUBLISH_WORKER_ENABLED must be true or false.");
  process.exit(1);
}

const publishWorkerIntervalMs = Number(
  process.env.PUBLISH_WORKER_INTERVAL_MS ?? 15_000,
);

if (
  !Number.isInteger(publishWorkerIntervalMs) ||
  publishWorkerIntervalMs < 5_000 ||
  publishWorkerIntervalMs > 300_000
) {
  console.error(
    "PUBLISH_WORKER_INTERVAL_MS must be an integer between 5000 and 300000.",
  );
  process.exit(1);
}

const autonomyWorkerIntervalMs = Number(
  process.env.AUTONOMY_WORKER_INTERVAL_MS ?? 15 * 60_000,
);

if (
  !Number.isInteger(autonomyWorkerIntervalMs) ||
  autonomyWorkerIntervalMs < 60_000 ||
  autonomyWorkerIntervalMs > 86_400_000
) {
  console.error(
    "AUTONOMY_WORKER_INTERVAL_MS must be an integer between 60000 and 86400000.",
  );
  process.exit(1);
}

const listeningWorkerIntervalMs = Number(
  process.env.LISTENING_WORKER_INTERVAL_MS ?? 15 * 60_000,
);
const listeningWorkerEnabled = readBooleanEnv("LISTENING_WORKER_ENABLED", true);

if (
  !Number.isInteger(listeningWorkerIntervalMs) ||
  listeningWorkerIntervalMs < 60_000 ||
  listeningWorkerIntervalMs > 86_400_000
) {
  console.error(
    "LISTENING_WORKER_INTERVAL_MS must be an integer between 60000 and 86400000.",
  );
  process.exit(1);
}

function readBooleanEnv(name: string, fallback: boolean): boolean {
  const raw = (process.env[name] ?? String(fallback)).trim().toLowerCase();

  if (raw !== "true" && raw !== "false") {
    console.error(`${name} must be true or false.`);
    process.exit(1);
  }

  return raw === "true";
}

/**
 * The agent runtime is opt-in. Even when enabled it starts in dry-run mode:
 * observation and proposals are allowed, execution is not.
 */
const agentRuntimeEnabled = readBooleanEnv("AGENT_RUNTIME_ENABLED", true);
const agentDryRun = readBooleanEnv("AGENT_DRY_RUN", true);

const agentWorkerIntervalMs = Number(
  process.env.AGENT_WORKER_INTERVAL_MS ?? 60_000,
);

if (
  !Number.isInteger(agentWorkerIntervalMs) ||
  agentWorkerIntervalMs < 15_000 ||
  agentWorkerIntervalMs > 3_600_000
) {
  console.error(
    "AGENT_WORKER_INTERVAL_MS must be an integer between 15000 and 3600000.",
  );
  process.exit(1);
}

const agentTaskBatchSize = Number(process.env.AGENT_TASK_BATCH_SIZE ?? 3);

if (
  !Number.isInteger(agentTaskBatchSize) ||
  agentTaskBatchSize < 1 ||
  agentTaskBatchSize > 20
) {
  console.error("AGENT_TASK_BATCH_SIZE must be an integer between 1 and 20.");
  process.exit(1);
}

/**
 * Secret used by the external scheduler that keeps a free Render instance
 * awake. The endpoint is disabled when this is unset rather than exposed.
 */
const keepAliveToken = process.env.KEEP_ALIVE_TOKEN?.trim() || null;

if (keepAliveToken && keepAliveToken.length < 16) {
  console.error("KEEP_ALIVE_TOKEN must be at least 16 characters.");
  process.exit(1);
}

const keepAliveIntervalMs = Number(
  process.env.KEEP_ALIVE_INTERVAL_MS ?? 10 * 60_000,
);

if (
  !Number.isInteger(keepAliveIntervalMs) ||
  keepAliveIntervalMs < 60_000 ||
  keepAliveIntervalMs > 86_400_000
) {
  console.error(
    "KEEP_ALIVE_INTERVAL_MS must be an integer between 60000 and 86400000.",
  );
  process.exit(1);
}

const aiApiKey =
  process.env.AI_API_KEY?.trim() ||
  process.env.GEMINI_API_KEY?.trim() ||
  process.env.GOOGLE_API_KEY?.trim() ||
  null;
const aiProvider =
  process.env.AI_PROVIDER?.trim() ||
  (process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim()
    ? "gemini"
    : "openai");
const usingGemini = aiProvider === "gemini";
const aiModel =
  process.env.AI_MODEL?.trim() ||
  (usingGemini ? "gemini-2.5-flash" : "gpt-4.1-mini");
/** Optional stronger model for research and editorial reasoning. */
const aiReasoningModel = process.env.AI_REASONING_MODEL?.trim() || null;
/** Optional cheaper model for short, low-risk tasks. */
const aiFastModel = process.env.AI_FAST_MODEL?.trim() || null;
/** Optional fallback model used when the primary model fails repeatedly. */
const aiFallbackModel = process.env.AI_FALLBACK_MODEL?.trim() || null;
const aiBaseUrl = (
  process.env.AI_BASE_URL?.trim() ||
  (usingGemini
    ? "https://generativelanguage.googleapis.com/v1beta/openai"
    : "https://api.openai.com/v1")
).replace(/\/+$/, "");
const aiTimeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 60_000);
const aiJsonModeRaw = (process.env.AI_JSON_MODE ?? "true").trim().toLowerCase();

if (!/^[A-Za-z0-9._-]+$/.test(aiProvider)) {
  console.error("AI_PROVIDER may only contain letters, numbers, dots, dashes and underscores.");
  process.exit(1);
}

if (
  !Number.isInteger(aiTimeoutMs) ||
  aiTimeoutMs < 5_000 ||
  aiTimeoutMs > 180_000
) {
  console.error("AI_TIMEOUT_MS must be an integer between 5000 and 180000.");
  process.exit(1);
}

if (aiJsonModeRaw !== "true" && aiJsonModeRaw !== "false") {
  console.error("AI_JSON_MODE must be true or false.");
  process.exit(1);
}

try {
  const url = new URL(aiBaseUrl);
  const isLocalHttp =
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

  if (
    url.protocol !== "https:" &&
    !(nodeEnv !== "production" && isLocalHttp)
  ) {
    throw new Error("invalid AI base URL");
  }
} catch {
  console.error("AI_BASE_URL must be a valid HTTPS URL (HTTP is allowed for localhost in development).");
  process.exit(1);
}

/**
 * Complimentary access is an env-only allowlist for design partners and a
 * time-boxed test. Matching verified emails receive a paid plan without a
 * Polar checkout until the expiry date, so it can be granted and revoked
 * without a database migration or a manual subscription row.
 */
const freeAccessEmails = (process.env.FREE_ACCESS_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

for (const email of freeAccessEmails) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(`FREE_ACCESS_EMAILS contains an invalid email: ${email}`);
    process.exit(1);
  }
}

/** Email allowlist for dashboard and API administrator access. */
const adminEmails = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

for (const email of adminEmails) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(`ADMIN_EMAILS contains an invalid email: ${email}`);
    process.exit(1);
  }
}

const freeAccessUntilRaw = process.env.FREE_ACCESS_UNTIL?.trim() || null;
let freeAccessUntil: Date | null = null;

if (freeAccessUntilRaw) {
  const parsed = new Date(freeAccessUntilRaw);

  if (Number.isNaN(parsed.getTime())) {
    console.error("FREE_ACCESS_UNTIL must be a valid ISO date.");
    process.exit(1);
  }

  freeAccessUntil = parsed;
}

const freeAccessPlanRaw = (
  process.env.FREE_ACCESS_PLAN ?? "pro"
)
  .trim()
  .toLowerCase();

if (freeAccessPlanRaw !== "monthly" && freeAccessPlanRaw !== "pro") {
  console.error("FREE_ACCESS_PLAN must be monthly or pro.");
  process.exit(1);
}

export const env = {
  NODE_ENV: nodeEnv as "development" | "test" | "production",
  HOST: host,
  PORT: port,
  DATABASE_URL: databaseUrl,
  AWS_REGION: awsRegion,
  AWS_ENDPOINT_URL_S3: s3Endpoint,
  AVATAR_S3_BUCKET: avatarS3Bucket,
  CONTENT_S3_BUCKET: contentS3Bucket,
  WEB_ORIGIN: webOrigins.join(","),
  LOG_LEVEL: logLevel as (typeof logLevels)[number],
  NEON_AUTH_BASE_URL: neonAuthBaseUrl,
  NEON_AUTH_ISSUER: neonAuthIssuer,
  NEON_AUTH_JWKS_URL: neonAuthJwksUrl,
  TOKEN_ENCRYPTION_KEY: tokenEncryptionKey,
  BSKY_OAUTH_SCOPE: blueskyOAuthScope,
  BSKY_OAUTH_REDIRECT_URI: blueskyOAuthRedirectUri,
  BSKY_OAUTH_CLIENT_METADATA_URL: blueskyOAuthMetadataUrl,
  X_CLIENT_ID: xClientId,
  X_CLIENT_SECRET: xClientSecret,
  X_PRO_ONLY: xProOnly,
  X_LISTENING_INTERVAL_MINUTES: xListeningIntervalMinutes,
  X_LISTENING_MAX_RESULTS: xListeningMaxResults,
  X_LISTENING_MAX_KEYWORDS: xListeningMaxKeywords,
  X_OBSERVE_INTERVAL_MINUTES: xObserveIntervalMinutes,
  X_OBSERVE_MAX_MENTIONS: xObserveMaxMentions,
  X_OBSERVE_MAX_POSTS: xObserveMaxPosts,
  X_METRICS_MAX_POSTS: xMetricsMaxPosts,
  X_OAUTH_REDIRECT_URI: xOauthRedirectUri,
  X_OAUTH_SCOPE: xOauthScope,
  PUBLISH_WORKER_ENABLED: publishWorkerEnabledRaw === "true",
  PUBLISH_WORKER_INTERVAL_MS: publishWorkerIntervalMs,
  AUTONOMY_WORKER_INTERVAL_MS: autonomyWorkerIntervalMs,
  LISTENING_WORKER_INTERVAL_MS: listeningWorkerIntervalMs,
  LISTENING_WORKER_ENABLED: listeningWorkerEnabled,
  AGENT_RUNTIME_ENABLED: agentRuntimeEnabled,
  AGENT_DRY_RUN: agentDryRun,
  AGENT_WORKER_INTERVAL_MS: agentWorkerIntervalMs,
  AGENT_TASK_BATCH_SIZE: agentTaskBatchSize,
  KEEP_ALIVE_TOKEN: keepAliveToken,
  KEEP_ALIVE_INTERVAL_MS: keepAliveIntervalMs,
  AI_API_KEY: aiApiKey,
  AI_PROVIDER: aiProvider,
  AI_MODEL: aiModel,
  AI_REASONING_MODEL: aiReasoningModel,
  AI_FAST_MODEL: aiFastModel,
  AI_FALLBACK_MODEL: aiFallbackModel,
  AI_BASE_URL: aiBaseUrl,
  AI_TIMEOUT_MS: aiTimeoutMs,
  AI_JSON_MODE: aiJsonModeRaw === "true",
  POLAR_ACCESS_TOKEN: process.env.POLAR_ACCESS_TOKEN?.trim() || null,
  POLAR_WEBHOOK_SECRET: process.env.POLAR_WEBHOOK_SECRET?.trim() || null,
  POLAR_MONTHLY_PRODUCT_ID: process.env.POLAR_MONTHLY_PRODUCT_ID?.trim() || null,
  POLAR_PRO_PRODUCT_ID: process.env.POLAR_PRO_PRODUCT_ID?.trim() || null,
  POLAR_SERVER: polarServer as "sandbox" | "production",
  FREE_ACCESS_EMAILS: freeAccessEmails,
  ADMIN_EMAILS: adminEmails,
  FREE_ACCESS_UNTIL: freeAccessUntil,
  FREE_ACCESS_PLAN: freeAccessPlanRaw as "monthly" | "pro",
  isProd,
};
