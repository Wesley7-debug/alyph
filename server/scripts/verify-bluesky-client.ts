import assert from "node:assert/strict";
import { env } from "../src/config/env";
import { blueskyOAuthContext } from "../src/integrations/social-platforms/providers/bluesky/oauth-context";
import { getBlueskyOAuthClient } from "../src/integrations/social-platforms/providers/bluesky/oauth-client";
import { prisma } from "../src/infrastructure/database/prisma";

const HANDLE = "slycodes.bsky.social";

/**
 * Proves the Bluesky connect handshake without approving anything:
 *
 * 1. The configured callback must be public, and the client metadata that the
 *    API serves must describe exactly that callback.
 * 2. Bluesky's authorization server must accept the client during PAR, which
 *    requires it to fetch the metadata URL from the public API.
 *
 * No consent is given and no tokens are issued; the flow state row this creates
 * in the database is deleted before the script returns.
 *
 * Run it with the production callback so it exercises what production does:
 *
 *   BSKY_OAUTH_REDIRECT_URI=https://<api-host>/api/oauth/bluesky/callback \
 *     npx tsx scripts/verify-bluesky-client.ts
 */
async function main() {
  const redirectUri = env.BSKY_OAUTH_REDIRECT_URI;
  assert(
    redirectUri.startsWith("https://"),
    `expected a public HTTPS callback, got ${redirectUri}`,
  );

  const client = await getBlueskyOAuthClient();
  const metadata = client.clientMetadata;
  const expectedClientId =
    env.BSKY_OAUTH_CLIENT_METADATA_URL ||
    `${new URL(redirectUri).origin}/api/oauth/bluesky/client-metadata.json`;

  console.log("metadata:", JSON.stringify(metadata, null, 2));

  assert.equal(metadata.client_id, expectedClientId, "client_id must be the metadata URL");
  assert.deepEqual(metadata.redirect_uris, [redirectUri], "callback must match the redirect");
  assert.equal(
    metadata.token_endpoint_auth_method,
    "none",
    "expected a public client with PKCE",
  );

  const user = await prisma.user.findFirst({ select: { id: true } });
  assert(user, "expected a user in this database");

  const known = new Set(
    (
      await prisma.oAuthState.findMany({
        where: { platform: "bluesky" },
        select: { stateHash: true },
      })
    ).map((row) => row.stateHash),
  );

  try {
    const url = await blueskyOAuthContext.run(
      { userId: user.id, identifier: HANDLE },
      () => client.authorize(HANDLE, { scope: env.BSKY_OAUTH_SCOPE }),
    );

    console.log("authorize url:", url.toString().slice(0, 400));

    assert.equal(url.protocol, "https:", "authorization must happen over HTTPS");
    assert(
      url.searchParams.has("request_uri") || url.searchParams.has("request"),
      "expected Bluesky to accept the PAR request",
    );
    console.log("Bluesky accepted the client metadata; the connect URL is ready.");
  } finally {
    const created = await prisma.oAuthState.findMany({
      where: { platform: "bluesky" },
      select: { stateHash: true },
    });
    const fresh = created
      .map((row) => row.stateHash)
      .filter((hash) => !known.has(hash));

    if (fresh.length > 0) {
      await prisma.oAuthState.deleteMany({ where: { stateHash: { in: fresh } } });
      console.log(`removed ${fresh.length} temporary flow state row(s)`);
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
