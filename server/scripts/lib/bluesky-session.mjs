/**
 * Shared Bluesky auth helper for the isolated connection tests.
 *
 * Reads BSKY_HANDLE and BSKY_APP_PASSWORD, calls createSession, and returns only
 * the fields the tests need. Tokens stay in memory and are never logged.
 */
import "dotenv/config";

export const PDS_URL = "https://bsky.social";
const TIMEOUT_MS = 20_000;

export function describeBlueskyError(payload, status, fallback) {
  const code =
    typeof payload?.error === "string" ? payload.error : `HTTP ${status}`;
  const detail =
    typeof payload?.message === "string"
      ? payload.message.replace(/\s+/g, " ").slice(0, 200)
      : fallback;

  return `${code}: ${detail}`;
}

export async function createBlueskySession() {
  const rawHandle = process.env.BSKY_HANDLE?.trim();
  const appPassword = process.env.BSKY_APP_PASSWORD?.trim();

  if (!rawHandle || !appPassword) {
    throw new Error(
      "Missing Bluesky credentials. Set BSKY_HANDLE and BSKY_APP_PASSWORD in server/.env.",
    );
  }

  // Bluesky accepts the handle with or without a leading "@".
  const handle = rawHandle.replace(/^@/, "");

  let response;

  try {
    response = await fetch(`${PDS_URL}/xrpc/com.atproto.server.createSession`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "Alyph-Bluesky-Connection-Test/1.0",
      },
      body: JSON.stringify({
        identifier: handle,
        password: appPassword,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "network error";
    throw new Error(`Could not reach Bluesky: ${reason}`);
  }

  // Never log the raw response: a successful createSession response contains
  // accessJwt and refreshJwt tokens.
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      `Bluesky authentication failed (${describeBlueskyError(
        payload,
        response.status,
        "Authentication was rejected.",
      )})`,
    );
  }

  const authenticatedHandle = payload?.handle;
  const did = payload?.did;
  const accessJwt = payload?.accessJwt;

  if (
    typeof authenticatedHandle !== "string" ||
    typeof did !== "string" ||
    typeof accessJwt !== "string"
  ) {
    throw new Error("Bluesky did not return a complete session.");
  }

  return {
    handle: authenticatedHandle,
    did,
    accessJwt,
  };
}
