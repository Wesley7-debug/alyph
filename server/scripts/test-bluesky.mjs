#!/usr/bin/env node
/**
 * Minimal Bluesky authentication check.
 *
 * Reads BSKY_HANDLE and BSKY_APP_PASSWORD from the environment, calls
 * `com.atproto.server.createSession`, and prints only the authenticated handle
 * and DID. Access and refresh tokens stay in memory and are never printed.
 *
 * This is a temporary connection test. It does not touch the database, store
 * credentials, or publish anything.
 */
import { createBlueskySession } from "./lib/bluesky-session.mjs";

try {
  const session = await createBlueskySession();

  console.log(`✔ Authenticated as @${session.handle}`);
  console.log(`  DID: ${session.did}`);
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Bluesky authentication failed.";
  console.error(`✖ ${message}`);
  process.exit(1);
}
