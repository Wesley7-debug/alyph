# Social Accounts and OAuth

This document describes the social-account module: what is implemented, how
the Bluesky and X OAuth flows work, the API routes, the data model, and what
remains for LinkedIn.

## Current status

| Platform | Connection | Publishing | API routes |
| --- | --- | --- | --- |
| Bluesky | Implemented with AT Protocol OAuth | Text + up to 4 images | Yes |
| X (Twitter) | Implemented with OAuth 2.0 + PKCE | Text + up to 4 images | Yes |
| LinkedIn | Not implemented | Not implemented | No |

Bluesky and X have connect/status/disconnect routes and registered publishing
providers today. Both publishers currently support text and images; video
publishing is the next media step. LinkedIn remains a provider shell documented
below so the next implementation is consistent with the existing providers.

## Code map

| Area | Location |
| --- | --- |
| User-facing routes | `server/src/features/social-accounts/social-accounts.routes.ts` |
| User-facing controllers | `server/src/features/social-accounts/social-accounts.controller.ts` |
| Unified account list | `server/src/features/social-accounts/social-accounts.service.ts` |
| Publish readiness | `server/src/features/social-accounts/social-accounts.service.ts` |
| Bluesky OAuth service | `server/src/features/social-accounts/bluesky-oauth.service.ts` |
| Bluesky public OAuth routes | `server/src/features/social-accounts/bluesky-oauth.routes.ts` |
| Bluesky public OAuth controller | `server/src/features/social-accounts/bluesky-oauth.controller.ts` |
| X OAuth service | `server/src/features/social-accounts/x-oauth.service.ts` |
| X publish-token helper | `server/src/features/social-accounts/x-oauth.service.ts` (`getXAccessToken`) |
| Provider contract | `server/src/integrations/social-platforms/platform.types.ts` |
| Provider error type | `server/src/integrations/social-platforms/platform.errors.ts` |
| Provider registration | `server/src/integrations/social-platforms/providers/register.ts` |
| X publisher | `server/src/integrations/social-platforms/providers/x/publish.ts` |
| Bluesky publisher | `server/src/integrations/social-platforms/providers/bluesky/publish.ts` |
| OAuth scope checks | `server/src/infrastructure/security/oauth-scopes.ts` |
| X public OAuth route | `server/src/features/social-accounts/x-oauth.routes.ts` |
| X public OAuth controller | `server/src/features/social-accounts/x-oauth.controller.ts` |
| SDK client | `server/src/integrations/social-platforms/providers/bluesky/oauth-client.ts` |
| Encrypted Prisma stores | `server/src/integrations/social-platforms/providers/bluesky/oauth-stores.ts` |
| Callback user context | `server/src/integrations/social-platforms/providers/bluesky/oauth-context.ts` |
| AES-256-GCM helpers | `server/src/infrastructure/security/token-crypto.ts` |
| Shared contracts | `shared/src/social-accounts.ts` |
| Prisma models | `server/prisma/schema.prisma` |
| Migration | `server/prisma/migrations/20261115233000_add_bluesky_oauth/` |
| Frontend page | `client/src/features/social-accounts/SocialAccountsPage.tsx` |
| Bluesky frontend card | `client/src/features/social-accounts/components/BlueskyConnectionCard.tsx` |
| X frontend card | `client/src/features/social-accounts/components/XConnectionCard.tsx` |
| Shared status badge | `client/src/features/social-accounts/components/ProviderStatusBadge.tsx` |
| Frontend API | `client/src/features/social-accounts/social-accounts-api.ts` |
| Frontend mutations | `client/src/features/social-accounts/useSocialAccounts.ts` |

The OAuth client is built on `@atproto/oauth-client-node`. Alyph does not
implement PKCE, DPoP, PAR, token exchange, or refresh cryptography itself.

## Data model

### `SocialAccount`

One row per connected platform identity.

- `userId` → `User.id`, cascade on user deletion.
- `platform` is `"bluesky"` or `"x"`.
- `did` is the namespaced external account ID:
  - Bluesky: the account DID, for example `did:plc:...`.
  - X: `x:<X numeric user id>`.
- `handle` is the Bluesky handle or X username.
- `pdsUrl` is the Bluesky PDS origin or the X profile URL.
- `scope` stores the granted OAuth scope.
- `status` is currently `CONNECTED` or `EXPIRED`.
- `tokenExpiresAt` mirrors the access-token expiry for display/monitoring.
- Unique `(userId, platform)` enforces one account per platform per Alyph user.
- Unique `(platform, did)` prevents one remote account being linked to two
  Alyph users.
- No access or refresh token is stored in this table.

### `OAuthSession`

Encrypted session keyed by the namespaced external account ID.

- Bluesky: contains the SDK token set and DPoP key material. The SDK updates
  this row automatically when it refreshes a token.
- X: contains the access token, refresh token, granted scope, and expiry. Alyph
  refreshes it server-side before expiry.
- `encryptedSession` is AES-256-GCM ciphertext prefixed with `v1.`.
- It intentionally has no foreign key to `SocialAccount`: the session is stored
  during the callback before the account row is created.
- X keys are namespaced as `x:<X user id>` so they cannot collide with a DID.

### `OAuthState`

Server-side, user-bound OAuth state.

- Stores a SHA-256 `stateHash`, never the raw state.
- `userId` ties the authorization to the Alyph user who initiated it.
- Expires after 10 minutes and is deleted after a successful callback.
- `identifier` keeps the submitted handle/DID for Bluesky fallback; X stores
  `"x"` because the X username is only known after the callback.
- For Bluesky, the SDK generates the `state` nonce and stores the encrypted
  PKCE/DPoP payload in this row. Alyph binds the row to the initiating user
  through an async context, and the app state travels inside the encrypted
  payload. For X, Alyph creates the row and stores the encrypted PKCE verifier
  and redirect URI there directly.

The provider flow payload lives on `OAuthState.encryptedState`:

- Bluesky: the encrypted PKCE/DPoP state, including the DPoP key and app state.
- X: the encrypted PKCE verifier and the exact redirect URI used to start the
  flow.
- Rows expire after 10 minutes. Expired rows are pruned opportunistically
  during new authorization starts and SDK state writes.

## Bluesky OAuth flow

```mermaid
sequenceDiagram
  participant Browser
  participant Alyph API
  participant SDK as @atproto/oauth-client-node
  participant PDS as Bluesky PDS

  Browser->>Alyph API: POST /api/social-accounts/bluesky/connect {identifier}
  Alyph API->>Alyph API: resolve DID, check cross-user link, prune old flows
  Alyph API->>SDK: authorize(identifier, {state, scope}) in user context
  SDK->>PDS: PAR + PKCE + DPoP
  SDK-->>Alyph API: authorization URL
  Alyph API-->>Browser: { authorizationUrl, expiresAt }
  Browser->>PDS: redirect to authorization URL
  PDS-->>Browser: consent screen
  PDS->>Browser: redirect to /api/oauth/bluesky/callback?code=...&state=...
  Browser->>Alyph API: GET callback
  Alyph API->>Alyph API: load state row, validate user + expiry
  Alyph API->>SDK: callback(params)
  SDK->>PDS: token exchange (DPoP-bound)
  SDK->>Alyph API: encrypted session store set()
  Alyph API->>PDS: resolve handle
  Alyph API->>Alyph API: upsert SocialAccount, delete state
  Alyph API-->>Browser: 302 /dashboard/accounts?bluesky=connected
```

### 1. Start authorization

`POST /api/social-accounts/bluesky/connect` with `{ "identifier": "alice.bsky.social" }`.

The service:

1. Resolves the handle/DID with the SDK identity resolver.
2. Rejects the request if that DID is already linked to another Alyph user.
3. Generates an opaque app state and prunes expired flows plus any older flow
   started by this user.
4. Calls `client.authorize()` inside a user context with
   `scope: "atproto transition:generic"`. The SDK generates the real `state`
   nonce and writes the encrypted PKCE/DPoP payload to `OAuthState`, keyed by
   that nonce; the row carries the initiating `userId` and the submitted
   handle/DID, and the app state is stored inside the encrypted payload.
5. Returns the PDS authorization URL. The state is hidden inside the pushed
   authorization request (PAR), not exposed in the URL.
6. Deletes the user's pending flow rows if authorization cannot start.

### 2. Callback and token exchange

The browser returns to:

```text
http://127.0.0.1:4000/api/oauth/bluesky/callback
```

The callback:

1. Reads the SDK-generated OAuth `state` from the redirect URL.
2. Loads the encrypted `OAuthState` row for that SDK state and extracts the
   Alyph app state stored inside the encrypted payload.
3. Validates the row's user, platform and expiry.
4. Runs `client.callback(params)` inside that user's context. The SDK reads and
   deletes the single-use state row before exchanging the code.
5. The SDK validates the state, exchanges the code, and persists an encrypted
   session. Its returned `state` must match the Alyph app state.
6. The session store refuses to overwrite a DID already owned by another user.
7. Alyph resolves the current handle, derives the PDS origin, and upserts the
   `SocialAccount` transactionally.
8. Deletes any remaining flow rows and redirects to the dashboard.

Success redirect:

```text
/dashboard/accounts?bluesky=connected
```

Failure redirect:

```text
/dashboard/accounts?bluesky=error&reason=invalid_state
```

Other reasons: `already_connected`, `authorization_failed`.

### 3. Status and automatic refresh

`GET /api/social-accounts/bluesky/status` returns account metadata only. It
never returns tokens, DPoP keys, or encrypted payloads.

The SDK refreshes access tokens transparently when a restored session is used.
The session store writes the refreshed token set back to `OAuthSession` and
updates `SocialAccount.tokenExpiresAt`. If the SDK cannot refresh and deletes
the session, the account is marked `EXPIRED`.

### 4. Disconnect

`DELETE /api/social-accounts/bluesky`:

1. Loads the user's connected account.
2. Attempts to revoke the session remotely through the SDK.
3. Deletes the encrypted session and account locally even if remote revocation
   fails.
4. Deletes any pending authorization state for the user.

## X OAuth flow

```mermaid
sequenceDiagram
  participant Browser
  participant Alyph API
  participant X as X OAuth

  Browser->>Alyph API: POST /api/social-accounts/x/connect
  Alyph API->>Alyph API: create state + PKCE verifier/challenge
  Alyph API->>Alyph API: store hashed state with encrypted flow payload
  Alyph API-->>Browser: { authorizationUrl, expiresAt }
  Browser->>X: redirect to authorization URL
  X-->>Browser: consent screen
  X->>Browser: redirect to /api/oauth/x/callback?code=...&state=...
  Browser->>Alyph API: GET callback
  Alyph API->>Alyph API: validate state, expiry and encrypted flow payload
  Alyph API->>X: token exchange with client credentials + code_verifier
  X-->>Alyph API: access_token + refresh_token
  Alyph API->>X: GET /2/users/me
  X-->>Alyph API: id + username
  Alyph API->>Alyph API: upsert SocialAccount + encrypted OAuthSession
  Alyph API-->>Browser: 302 /dashboard/accounts?x=connected
```

### 1. Start authorization

`POST /api/social-accounts/x/connect` does not need a body. The service:

1. Generates a random 32-byte state value and a PKCE verifier.
2. Stores the SHA-256 state hash with the initiating `userId`, the encrypted
   PKCE verifier and the exact redirect URI, and a 10-minute expiry.
3. Builds the X authorization URL with `response_type=code`, the client ID,
   the public callback URI, the configured scope, `state`, and the S256 code
   challenge.
4. Returns the URL to the browser. The frontend only accepts an `https:`
   authorization URL.

### 2. Callback and token exchange

X requires a public HTTPS callback. The development callback is the ngrok
tunnel that points at the local API:

```text
https://<ngrok-domain>/api/oauth/x/callback
```

The callback:

1. Hashes the returned `state` and looks up the user-bound `OAuthState` row.
2. Decrypts the stored flow payload and validates its expiry.
3. Exchanges the authorization code at `https://api.x.com/2/oauth2/token`
   with the stored PKCE verifier. When `X_CLIENT_SECRET` is set, the request
   uses HTTP Basic client authentication; without it, the request uses public
   client PKCE.
4. Fetches `GET https://api.x.com/2/users/me` with the access token.
5. Rejects the connection if the X user ID is already linked to another Alyph
   user.
6. Upserts the `SocialAccount` row and stores the encrypted access/refresh token
   session under `x:<X user id>`.
7. Deletes the state row and redirects to the dashboard.

Success redirect:

```text
/dashboard/accounts?x=connected
```

Failure redirect:

```text
/dashboard/accounts?x=error&reason=invalid_state
```

Other reasons: `already_connected`, `denied`, `not_configured`,
`authorization_failed`.

### 3. Status and refresh

`GET /api/social-accounts/x/status` returns account metadata only. If the
access token is close to expiry, the server refreshes it with the stored refresh
token, updates the encrypted session, and updates
`SocialAccount.tokenExpiresAt`. If refresh fails, the session is removed and the
account is marked `EXPIRED`.

### 4. Disconnect

`DELETE /api/social-accounts/x`:

1. Loads the user's connected X account.
2. Attempts to revoke the access token at X's revocation endpoint.
3. Deletes the encrypted session and account locally even if remote revocation
   fails.
4. Deletes any pending X authorization state for the user.

## API routes

### Authenticated routes

All require `Authorization: Bearer <Neon Auth JWT>`.

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| `GET` | `/api/social-accounts` | — | `200 SocialAccountSummary[]` |
| `POST` | `/api/social-accounts/bluesky/connect` | `{ "identifier": "handle-or-did" }` | `200 { authorizationUrl, expiresAt }` |
| `GET` | `/api/social-accounts/bluesky/status` | — | `200 BlueskyConnectionStatus` |
| `DELETE` | `/api/social-accounts/bluesky` | — | `204 No Content` |
| `POST` | `/api/social-accounts/x/connect` | — | `200 { authorizationUrl, expiresAt }` |
| `GET` | `/api/social-accounts/x/status` | — | `200 XConnectionStatus` |
| `DELETE` | `/api/social-accounts/x` | — | `204 No Content` |
| `PATCH` | `/api/social-accounts/:platform/permissions` | `{ "publishing": true }` | `200 SocialAccountPermissions` |

Bluesky connect errors:

- `400 VALIDATION_ERROR` — missing/invalid handle or DID.
- `400 BLUESKY_AUTHORIZATION_START_FAILED` — PDS/SDK could not start OAuth.
- `409 BLUESKY_ALREADY_CONNECTED` — DID belongs to another Alyph user.
- `401 UNAUTHENTICATED` — missing/expired bearer token.

Status response shape:

```json
{
  "platform": "bluesky",
  "connected": true,
  "account": {
    "id": "cuid",
    "platform": "bluesky",
    "did": "did:plc:example",
    "handle": "alice.bsky.social",
    "pdsUrl": "https://bsky.social",
    "status": "CONNECTED",
    "connectedAt": "2026-11-16T00:00:00.000Z",
    "tokenExpiresAt": "2026-11-16T01:00:00.000Z",
    "permissions": {
      "publishing": false,
      "comments": false,
      "analytics": false,
      "updatedAt": null
    }
  }
}
```

When disconnected, `connected` is `false` and `account` is `null`.

X status response shape:

```json
{
  "platform": "x",
  "connected": true,
  "account": {
    "id": "cuid",
    "platform": "x",
    "xUserId": "1234567890",
    "username": "alice",
    "profileUrl": "https://x.com/alice",
    "status": "CONNECTED",
    "connectedAt": "2026-11-17T00:00:00.000Z",
    "tokenExpiresAt": "2026-11-17T02:00:00.000Z",
    "permissions": {
      "publishing": false,
      "comments": false,
      "analytics": false,
      "updatedAt": null
    }
  }
}
```

Unified account list:

`GET /api/social-accounts` returns every connected or expired account in one
provider-neutral shape. It is the source the composer uses to decide which
accounts can be selected.

```json
[
  {
    "id": "cuid",
    "platform": "x",
    "handle": "alice",
    "profileUrl": "https://x.com/alice",
    "status": "CONNECTED",
    "connectedAt": "2026-11-17T00:00:00.000Z",
    "tokenExpiresAt": "2026-11-17T02:00:00.000Z",
    "permissions": {
      "publishing": true,
      "comments": false,
      "analytics": false,
      "updatedAt": "2026-11-17T00:05:00.000Z"
    },
    "canPublish": false,
    "publishUnavailableReason": "Reconnect X and grant permission to publish posts."
  }
]
```

`canPublish` is true only when all of these hold:

- the account status is `CONNECTED`;
- the user enabled the `publishing` permission;
- a provider is registered for the platform;
- the encrypted session still exists;
- the granted scope includes the provider's publish scope (`tweet.write` for X,
  `transition:generic` or `app.bsky.feed.post` for Bluesky).

X image publishing additionally needs `media.write`; the publisher reports a
clear `X_MEDIA_SCOPE_REQUIRED` error if that scope is missing, rather than
silently dropping the image. When `canPublish` is false,
`publishUnavailableReason` is a user-facing explanation.

### 5. Permissions

`PATCH /api/social-accounts/:platform/permissions` where `platform` is
`bluesky` or `x`. At least one boolean is required:

```json
{ "publishing": true, "comments": true, "analytics": false }
```

Permissions are opt-in and default to `false` for every newly connected
account. They are stored per user + platform and survive reconnecting the same
account; connecting a different account resets them to off. Each flag only
takes effect when the granted OAuth scope also allows the action, so a toggle
can enable Alyph behaviour but cannot grant access the platform did not
authorise. Returns the updated `SocialAccountPermissions`.

Errors:

- `400 VALIDATION_ERROR` — body is not an object, a value is not boolean, or no
  permission was provided.
- `404 SOCIAL_ACCOUNT_NOT_FOUND` — no account is connected for that platform.
- `404 SOCIAL_PLATFORM_UNKNOWN` — platform is not `bluesky` or `x`.

`POST /api/social-accounts/x/connect` returns
`503 X_NOT_CONFIGURED` if the X client ID, client secret, or public callback URI
is missing.

### Public OAuth routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/oauth/bluesky/client-metadata.json` | SDK client metadata (loopback in development) |
| `GET` | `/api/oauth/bluesky/jwks.json` | Client JWKS (empty for a loopback public client) |
| `GET` | `/api/oauth/bluesky/callback` | Bluesky redirect target; redirects to the dashboard |
| `GET` | `/api/oauth/x/callback` | X redirect target; redirects to the dashboard |

## Frontend behavior

The `/dashboard/accounts` page is the connection surface.

- On load it calls both `GET /api/social-accounts/bluesky/status` and
  `GET /api/social-accounts/x/status`.
- Bluesky disconnected: shows a handle/DID field. Submitting calls the connect
  route and then navigates the browser to `authorizationUrl`.
- X disconnected: shows a compact Connect X button. Clicking it calls
  `POST /api/social-accounts/x/connect` and redirects to X.
- Connected: shows provider metadata and a disconnect confirmation. Tokens are
  never part of the response or UI.
- Connected: also shows the opt-in permission toggles (publishing, comments,
  analytics). Each toggle calls `PATCH /api/social-accounts/:platform/permissions`
  and refetches that provider's status.
- Expired: shows a reconnect prompt.
- Returning from OAuth: the API redirects to
  `/dashboard/accounts?bluesky=connected` or
  `/dashboard/accounts?x=connected`. Errors use
  `?<provider>=error&reason=...`. The page shows a toast, invalidates that
  provider's status query, and removes the query string.
- LinkedIn is visibly marked as upcoming; it does not call the API.

The frontend uses the shared `api` client, so the Neon Auth bearer token is
attached automatically. The only redirect target accepted by the UI is an
`https:` authorization URL returned by the Alyph API.

## Security properties

- State is random, hashed at rest, user-bound, single-use, and expires.
- Bluesky: the SDK handles PKCE, DPoP, PAR, token exchange, and refresh.
- X: Alyph uses OAuth 2.0 Authorization Code + PKCE (S256). The client secret
  stays on the server; the PKCE verifier is encrypted in `OAuthState`.
- OAuth sessions and flow state are encrypted with AES-256-GCM.
- No token, refresh token, DPoP key, client secret, or PKCE verifier is returned
  to the client or logged.
- Request/error logs strip query strings, so callback codes and state are not
  logged.
- Unique constraints prevent one remote DID from being linked to two Alyph
  users.
- The callback session store refuses cross-user overwrites, and its delete hook
  cannot expire another user's account.
- Account deletion cascades to social accounts and OAuth state.
- `TOKEN_ENCRYPTION_KEY` must be backed up. Losing it makes stored sessions
  unreadable; rotating it requires a migration plan.

## Configuration

Required server variables:

| Variable | Purpose |
| --- | --- |
| `HOST` | Bind address; defaults to `127.0.0.1` in development and `0.0.0.0` in production |
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `NEON_AUTH_BASE_URL` | Managed Better Auth base URL |
| `TOKEN_ENCRYPTION_KEY` | Base64/hex 32-byte AES-256-GCM key |
| `BSKY_OAUTH_SCOPE` | OAuth scope; defaults to `atproto transition:generic` |
| `BSKY_OAUTH_REDIRECT_URI` | Bluesky callback. Defaults to `https://$RENDER_EXTERNAL_HOSTNAME/api/oauth/bluesky/callback` on Render and to the loopback `http://127.0.0.1:<port>/api/oauth/bluesky/callback` elsewhere |
| `BSKY_OAUTH_CLIENT_METADATA_URL` | Optional override of the discoverable `client_id`; defaults to `<callback origin>/api/oauth/bluesky/client-metadata.json` |
| `X_CLIENT_ID` | X OAuth 2.0 client ID |
| `X_CLIENT_SECRET` | Matching confidential-app secret; leave empty for public PKCE apps |
| `X_OAUTH_REDIRECT_URI` | Public HTTPS X callback, exactly matching the X portal |
| `X_OAUTH_SCOPE` | X scopes; defaults to `tweet.read tweet.write media.write users.read offline.access` |
| `AVATAR_S3_BUCKET` | Private S3 bucket for avatars |
| `AWS_REGION` | S3 region |
| `AWS_ENDPOINT_URL_S3` | Neon Object Storage endpoint; omit for native AWS S3 |
| `AWS_ACCESS_KEY_ID` | S3 access key, preferably injected by the platform |
| `AWS_SECRET_ACCESS_KEY` | S3 secret key, preferably injected by the platform |

For Neon Object Storage, pull the branch-scoped AWS values without committing
them:

```bash
neon env pull \
  --project-id <project-id> \
  --branch production \
  --service object-storage \
  --file server/.env
```

The local loopback client uses:

```text
http://127.0.0.1:4000/api/oauth/bluesky/callback
```

The API binds to `127.0.0.1` in development so it is reachable from the local
browser and ngrok without being exposed to the local network. Container
deployments can set `HOST=0.0.0.0`. Binding only to IPv6 (`::`) makes the
browser report `ERR_CONNECTION_REFUSED` after Bluesky consent.

X does not accept localhost callbacks. `npm run dev` also starts an ngrok
tunnel to the API on port `4000`; the ngrok CLI must be installed and
authenticated. Use the public HTTPS URL it prints:

```text
X_OAUTH_REDIRECT_URI=https://<ngrok-domain>/api/oauth/x/callback
```

Set the exact same URL as `X_OAUTH_REDIRECT_URI` in `server/.env` and in the X
developer portal under **User authentication settings → Callback URI /
Redirect URL**. Use a reserved ngrok domain to keep the callback stable. If
the URL changes, update both places and restart `npm run dev` before starting
OAuth.

Free ngrok shows a browser warning page on first visit to a domain. Open the
ngrok URL in the same browser and click **Visit Site** once before starting the
X connection, or use a paid/static ngrok domain or another HTTPS tunnel.

### `ERR_NGROK_3004`

Ngrok serves this page when the API on port `4000` does not return a complete
HTTP response — usually because `tsx watch` restarted the API mid-request
(any server file save), the API crashed, or it failed to start (for example a
missing env var or a schema that has not been migrated). Check the API terminal
for the real error, then restart `npm run dev`. The client turns gateway and
network failures into a short, human-readable message instead of showing the
ngrok page.

## Production notes

Development uses the AT Protocol loopback client, which is why the default
callback is `http://127.0.0.1:<port>/api/oauth/bluesky/callback`. A loopback
callback makes the browser hand the code to whatever host owns that port, so it
cannot be used from a hosted deployment: after consent Bluesky would send the
browser to `127.0.0.1` on the visitor's own machine instead of the API.

Production therefore uses a public callback, which turns Alyph into a
discoverable web client. On Render it is derived automatically from
`RENDER_EXTERNAL_HOSTNAME`, and can be pinned explicitly:

```text
BSKY_OAUTH_REDIRECT_URI=https://<api-host>/api/oauth/bluesky/callback
```

With that set, `oauth-client.ts` publishes discoverable metadata whose
`client_id` is `<api-host>/api/oauth/bluesky/client-metadata.json` — Bluesky
fetches that exact URL, so it must be public, return `200 application/json` with
no redirect, and describe the same redirect URI. The client is public
(`token_endpoint_auth_method: "none"`), with PKCE, DPoP and PAR providing the
protection a hosted service has no client secret to add. Everything else — the
encrypted state/session stores and the redirect back to `WEB_ORIGIN`
`/dashboard/accounts` — is unchanged.

`server/scripts/verify-bluesky-client.ts` checks the whole handshake without
asking for consent: it builds the client, asserts the metadata matches the
callback, and lets Bluesky's authorization server fetch the metadata URL. Run it
with `BSKY_OAUTH_REDIRECT_URI` set to the public callback.

Also replace `requestLocalLock` with a distributed lock before running multiple
API instances. The local lock only serializes refreshes inside one process.

## X implementation notes

- X is implemented as a confidential OAuth 2.0 client: authorization code, PKCE
  S256, and HTTP Basic client authentication at the token endpoint.
- `X_OAUTH_SCOPE` defaults to
  `tweet.read tweet.write media.write users.read offline.access`. The X app must
  have Read and write permissions, and existing connections must be
  re-authorized before `canPublish` becomes true.
- The X user ID is stored as `x:<id>` in the existing `SocialAccount.did`
  column. Username goes in `handle`, and `pdsUrl` holds the profile URL.
- X access and refresh tokens are encrypted in `OAuthSession` under the same
  namespaced key.
- The callback must be public HTTPS. Local development uses ngrok.
- Publishing is implemented through the registered `SocialProvider`. The X
  publisher supports text and up to four JPEG/PNG/WebP/GIF images. Video
  publishing is deliberately deferred until chunked upload and processing
  status handling are added.

## Publishing providers

Publishing is split from OAuth and from the logical post:

- `Post` holds the shared body, media and schedule.
- `PostPublication` holds one account's delivery, copy override and status.
- `SocialProvider.publish()` performs the network call for one publication.

The provider contract receives `userId`, `accountId`, the effective text, media
bytes and the publication's `idempotencyKey`. Media bytes are loaded from the
private content bucket by the orchestrator; providers never receive signed
storage URLs. Providers re-check account ownership, connection status and the
user's publishing permission before using a token.

Provider failures use `PublishError`, which carries a stable `code`, a
`retryable` flag, an `ambiguous` flag, the provider HTTP status and an optional
retry delay. Network/server failures after a create request set
`ambiguous: true`; the publishing worker marks those `NEEDS_REVIEW` rather than
retrying automatically, because the post may already exist.

Current media support:

| Platform | Text | Images | Video |
| --- | --- | --- | --- |
| X | 280 characters | Up to 4 JPEG/PNG/WebP/GIF; 5 MB each, 15 MB GIF | Deferred |
| Bluesky | 300 characters | Up to 4 JPEG/PNG/WebP/GIF; 1 MB each | Deferred |
| LinkedIn | Not implemented | Not implemented | Not implemented |

`server/src/app.ts` imports `platforms/providers/register.ts` once at startup.
Run the registration smoke test without making network calls:

```bash
npm run test:providers -w @alyph/server
```

## Adding LinkedIn

LinkedIn is not implemented. The planned integration is OAuth 2.0 3-legged
authorization.

1. Add `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` (server only).
2. Implement `/api/oauth/linkedin/callback` plus authenticated connect/status/
   disconnect routes.
3. Request identity and publishing scopes. Company-page publishing needs
   organization scopes and an organization URN.
4. Store the member URN, display name, and avatar. Plan for multiple
   organizations per user before relaxing the current
   `(userId, platform)` uniqueness rule.
5. Handle refresh-token availability according to LinkedIn's current program
   requirements.
6. Add a provider-level access-token refresh service if LinkedIn's token
   lifetime cannot be handled by a generic SDK.

## Shared model work before LinkedIn

- `SocialAccount.did` and `pdsUrl` are overloaded: Bluesky uses a DID and PDS
  origin, while X uses `x:<id>` and a profile URL. Add generic
  `providerAccountId`, `username`, `avatarUrl`, and `metadata` fields, or use
  provider-specific detail tables before adding more providers.
- `OAuthSession` is keyed by the namespaced external account ID. X uses the
  `x:` prefix. A future `platform` column would make this explicit.
- Provider flow payloads share the `OAuthState` row and the provider is
  resolved through `OAuthState.platform`; keep state values unique per flow.
- Keep one account per platform per user until product requirements allow
  multiple pages/orgs per platform.

## Related: avatar uploads

The settings module uses the same S3-compatible storage:

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| `PUT` | `/api/settings/avatar` | Raw JPEG/PNG/WebP, max 5 MB | `200 AccountSettings` |
| `DELETE` | `/api/settings/avatar` | — | `200 AccountSettings` |

`User.avatarUrl` stores the private object key (`avatars/<userId>/<uuid>.<ext>`).
API responses replace that key with a short-lived signed URL. External avatar
URLs from Neon Auth continue to pass through unchanged.

## Verification

```bash
npm run typecheck -w @alyph/shared
npm run typecheck -w @alyph/server
npm run typecheck -w @alyph/client
npx prisma migrate deploy
npm run dev
```

Manual Bluesky test:

1. Sign in to Alyph.
2. Open Settings → Profile and upload a JPEG/PNG/WebP image.
3. Open Social accounts and start a Bluesky connection.
4. Approve the consent screen at the PDS.
5. Confirm the dashboard shows `bluesky=connected`.
6. Refresh the page and confirm status remains connected.
7. Disconnect and confirm the account and encrypted session are removed.

Manual X test:

1. Start the API on port `4000` and `ngrok http 4000`.
2. Add the exact `https://<ngrok-domain>/api/oauth/x/callback` URL to the X
   developer portal and to `server/.env`.
3. Open the ngrok URL in the browser and click through the free-tier warning
   once.
4. Sign in to Alyph, open Social accounts, and click **Connect X**.
5. Approve the X consent screen and confirm the dashboard shows
   `/dashboard/accounts?x=connected`.
6. Refresh and confirm the X status remains connected.
7. Disconnect and confirm the account and encrypted session are removed.

If X returns `invalid_client`, the client ID or secret does not match the X app.
If the app is configured for Read permission only, requesting `tweet.write`
causes a consent error. Enable Read and write on the X app before reconnecting.
`GET /api/social-accounts` reports `canPublish: false` with a reconnect reason
until the stored scope includes `tweet.write`.
