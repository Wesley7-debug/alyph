#!/usr/bin/env node
/**
 * Minimal Bluesky publishing check.
 *
 * Authenticates with the existing Bluesky environment variables, then creates
 * one `app.bsky.feed.post` record through `com.atproto.repo.createRecord`.
 * Prints only the returned post URI and CID. Credentials and tokens are never
 * logged, and nothing is stored in the database.
 */
import {
  PDS_URL,
  createBlueskySession,
  describeBlueskyError,
} from "./lib/bluesky-session.mjs";

const POST_TEXT = "Testing Alyph's Bluesky integration. 🚀";
const TIMEOUT_MS = 20_000;

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

let session;

try {
  session = await createBlueskySession();
} catch (error) {
  fail(
    error instanceof Error ? error.message : "Bluesky authentication failed.",
  );
}

const createdAt = new Date().toISOString();

let response;

try {
  response = await fetch(`${PDS_URL}/xrpc/com.atproto.repo.createRecord`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${session.accessJwt}`,
      "Content-Type": "application/json",
      "User-Agent": "Alyph-Bluesky-Publish-Test/1.0",
    },
    body: JSON.stringify({
      repo: session.did,
      collection: "app.bsky.feed.post",
      record: {
        $type: "app.bsky.feed.post",
        text: POST_TEXT,
        createdAt,
      },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
} catch (error) {
  const reason = error instanceof Error ? error.message : "network error";
  fail(`Could not reach Bluesky: ${reason}`);
}

const payload = await response.json().catch(() => null);

if (!response.ok) {
  fail(
    `Bluesky publish failed (${describeBlueskyError(
      payload,
      response.status,
      "The post was rejected.",
    )})`,
  );
}

const uri = payload?.uri;
const cid = payload?.cid;

if (typeof uri !== "string" || typeof cid !== "string") {
  fail("Bluesky did not return a post URI and CID.");
}

console.log("✔ Published Bluesky post");
console.log(`  URI: ${uri}`);
console.log(`  CID: ${cid}`);
