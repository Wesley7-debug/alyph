# Alyph

**Social media management, handled.**

Alyph manages social media for a business. One person owns one Alyph account and
one brand — there are no workspaces, teams, members or membership systems.

Alyph starts with **X, Bluesky and LinkedIn**, and is structured so Instagram,
TikTok and YouTube can be added without reworking the product.

> **Current scaffold state**
>
> Authentication, the dashboard shell, the module boundaries, **account
> settings**, the **single brand profile**, the **content library**, the
> **Bluesky and X OAuth backends**, and **posts, scheduling and publishing**
> are in place. Bluesky uses AT Protocol OAuth and X uses OAuth 2.0 + PKCE,
> both with encrypted Prisma-backed token storage. Strategies, listening,
> engagement and analytics remain placeholders.
>
> This repository is a **Vite + React** client and an **Express + TypeScript**
> API, connected by a shared contracts package. It is not a Next.js app. The
> existing Vite/Express setup, Neon PostgreSQL and Prisma are preserved.

---

## Product scope

Core capabilities the architecture is ready for:

- AI-powered social media management with hybrid autonomy.
- Brand profiles and AI brand memory.
- Social account connections.
- A content library for storing and recycling images and videos.
- AI-generated weekly content strategies.
- Automatic content selection and recycling.
- Manual post creation and scheduling.
- Automated publishing.
- Social listening and brand monitoring.
- Engagement management and approval workflows.
- Performance analytics.

---

## Documentation

- [Brand](docs/brands.md) — the single business profile, AI memory and
  autonomy settings.
- [Social accounts and OAuth](docs/social-accounts.md) — Bluesky and X flows,
  API routes, data model, security, ngrok callback setup, and LinkedIn notes.
- [Posts, scheduling and publishing](docs/posts.md) — drafts, calendar,
  scheduling/cancellation, the durable queue, retries and worker settings.
- [Deploying on Oracle Cloud Always Free](docs/deploy-oracle.md) — always-on
  VM setup, Caddy HTTPS, systemd, environment and deployment checklist.
- [Monitoring, keep-alive and worker health](docs/monitoring.md) — Render Free
  external pings, durable heartbeats, queue health and the admin dashboard.

## Project structure

```text
alyph/
├─ client/                         Vite + React + TypeScript web app
│  └─ src/
│     ├─ components/               Logo, ProtectedRoute, auth UI, module placeholder
│     ├─ features/
│     │  ├─ dashboard/             Authenticated shell, sidebar, navigation
│     │  ├─ overview/              Account overview
│     │  ├─ brands/                Brand profiles and AI memory (Settings)
│     │  ├─ social-accounts/       Bluesky OAuth connection UI
│     │  ├─ content/               Content library (upload, tag, preview)
│     │  ├─ strategies/            Weekly strategies page (placeholder)
│     │  ├─ posts/                 Composer, list, calendar and delivery status
│     │  ├─ listening/             Social listening page (placeholder)
│     │  ├─ engagement/            Engagement page (placeholder)
│     │  ├─ analytics/             Analytics page (placeholder)
│     │  └─ settings/              Account settings (profile, prefs, brands)
│     ├─ lib/                      API client, Neon auth client, query client
│     ├─ pages/                    Landing, sign-in, auth callback, 404
│     └─ store/                    Auth session state
├─ server/                         Express + TypeScript API
│  ├─ prisma/
│  │  ├─ schema.prisma             User, social accounts, OAuth storage
│  │  └─ migrations/               Legacy history + settings + Bluesky OAuth
│  └─ src/
│     ├─ features/                 Business capabilities; each owns its API and logic
│     │  ├─ auth/                  Neon auth routes, handlers, services and serializer
│     │  ├─ health/                Health endpoint
│     │  ├─ brands/, content/, posts/, settings/, social-accounts/, …
│     │  └─ intelligence/          Shared brand, content and performance context
│     ├─ integrations/             External AI and social-platform adapters
│     │  ├─ ai/                    AI provider contract, registry and adapters
│     │  └─ social-platforms/      Platform contract, registry and providers
│     ├─ infrastructure/           Technical services used across features
│     │  ├─ database/              Prisma client and database error helpers
│     │  ├─ errors/                Shared HTTP error type
│     │  ├─ logging/               Application logger
│     │  ├─ security/              Token encryption, OAuth scopes and auth cookies
│     │  └─ time/                  Timezone utilities
│     ├─ config/                   Environment configuration
│     ├─ middleware/               Auth, request logging and error handling
│     ├─ routes/                   API router composition
│     ├─ types/                    Express type augmentation
│     ├─ workers/                  Background worker registration and jobs
│     ├─ app.ts                    Express app assembly
│     └─ index.ts                  Server bootstrap + graceful shutdown
├─ shared/                         Framework-free TypeScript contracts
│  └─ src/                         auth, settings, brands, accounts, content,
│                                  strategies, posts, listening, engagement,
│                                  analytics
├─ scripts/setup.mjs
└─ package.json                    npm workspaces + root scripts
```

### Why this shape

- **Feature modules** own their route, service and data access. Nothing crosses
  module boundaries except through shared contracts.
- **Platform integrations** are isolated behind `SocialProvider`. Publishing
  orchestration never imports a vendor SDK directly.
- **AI services** are isolated behind `AiProvider`. Feature modules call
  `aiService`, never a vendor client.
- **Workers** are registered centrally by name. No scheduler runs yet.
- **One account** means every future row is scoped by `User.id`; there is no
  workspace or membership join to design around.

---

## Quickstart

Requirements: **Node.js 22+**, npm, a **Neon PostgreSQL** database, and a
Neon Auth configuration.

1. Install dependencies (already present in this checkout):

   ```bash
   npm install
   ```

2. Copy the environment files:

   ```bash
   copy server\.env.example server\.env
   copy client\.env.example client\.env
   ```

3. In `server/.env`, set:

   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require"
   NEON_AUTH_BASE_URL="https://ep-xxxx.neonauth.region.aws.neon.tech/neondb/auth"
   ```

4. In `client/.env`, set the same Neon Auth URL:

   ```env
   VITE_NEON_AUTH_URL="https://ep-xxxx.neonauth.region.aws.neon.tech/neondb/auth"
   ```

5. Configure Neon Auth in the Neon Console:

   - Enable the **Magic Link** plugin and allow new user registration.
   - Add `http://localhost:5173` (and your production web origin) under
     **Trusted domains**.

6. Start both apps:

   ```bash
   npm run dev
   ```

- This also exposes the local API on a public ngrok HTTPS URL. Install and
  authenticate the ngrok CLI before starting the full dev command.
- Client: <http://localhost:5173>
- Server health: <http://localhost:4000/api/health>
- Module scaffold example: <http://localhost:4000/api/brands>

### Scripts

| Command            | What it does                                |
| ------------------ | ------------------------------------------- |
| `npm run dev`      | Run the API, web app, and ngrok API tunnel  |
| `npm run dev:server` | API only (`tsx watch`)                    |
| `npm run dev:client` | Web app only (`vite`)                     |
| `npm run dev:ngrok` | Expose the local API on port 4000          |
| `npm run typecheck` | Type-check server and client               |
| `npm run build`    | Build the API and web app                   |
| `npm run test:providers` | Check X/Bluesky provider registration |
| `npm run db:generate` | Generate Prisma client                   |
| `npm run db:migrate` | Create and apply a development migration  |
| `npm run db:deploy` | Apply committed migrations                  |
| `npm run db:studio` | Open Prisma Studio                          |

---

## Authentication

Authentication is handled by **Neon Managed Better Auth**:

1. The browser signs in with a magic link or Google.
2. Neon returns a JWT.
3. `client/src/lib/auth-client.ts` attaches the token to API requests.
4. `server/src/middleware/auth.middleware.ts` verifies it against Neon's JWKS.
5. `server/src/features/auth/auth.service.ts` links the Neon `sub` to the local
   `User` row, creating the account on first sign-in.

The local `User` row is the Alyph account. Its single `Brand`, social accounts,
OAuth state, content and posts are owned directly by it. `Post`,
`PostPublication`, `PostMedia` and `PublishAttempt` are implemented; the
remaining strategy, listening and analytics models are still planned.

---

## API surface

| Method | Path                     | Status                        |
| ------ | ------------------------ | ----------------------------- |
| GET    | `/api/health`            | Ready                         |
| GET    | `/api/auth/me`           | Ready (requires bearer token) |
| POST   | `/api/auth/logout`       | Ready (clears legacy cookie)  |
| GET    | `/api/brands`            | Ready (requires bearer token) |
| GET    | `/api/content`           | Ready (requires bearer token) |
| GET    | `/api/social-accounts`                 | Ready (requires bearer token) |
| POST   | `/api/social-accounts/bluesky/connect` | Ready (requires bearer token) |
| GET    | `/api/social-accounts/bluesky/status`  | Ready (requires bearer token) |
| DELETE | `/api/social-accounts/bluesky`         | Ready (requires bearer token) |
| POST   | `/api/social-accounts/x/connect`       | Ready (requires bearer token) |
| GET    | `/api/social-accounts/x/status`        | Ready (requires bearer token) |
| DELETE | `/api/social-accounts/x`               | Ready (requires bearer token) |
| GET    | `/api/oauth/bluesky/client-metadata.json` | Public |
| GET    | `/api/oauth/bluesky/jwks.json`            | Public |
| GET    | `/api/oauth/bluesky/callback`             | Public (redirects to the dashboard) |
| GET    | `/api/oauth/x/callback`                   | Public (redirects to the dashboard) |
| GET    | `/api/posts`             | Ready (requires bearer token) |
| POST   | `/api/posts`             | Ready (requires bearer token) |
| GET    | `/api/posts/calendar`    | Ready (requires bearer token) |
| GET    | `/api/posts/:postId`     | Ready (requires bearer token) |
| PATCH  | `/api/posts/:postId`     | Ready (requires bearer token) |
| DELETE | `/api/posts/:postId`     | Ready (requires bearer token) |
| POST   | `/api/posts/:postId/schedule` | Ready (requires bearer token) |
| POST   | `/api/posts/:postId/cancel`   | Ready (requires bearer token) |
| POST   | `/api/publishing/posts/:postId/retry` | Ready (requires bearer token) |
| GET    | `/api/strategies`        | Placeholder (`501`)           |
| GET    | `/api/listening`         | Placeholder (`501`)           |
| GET    | `/api/engagement`        | Placeholder (`501`)           |
| GET    | `/api/analytics`         | Placeholder (`501`)           |
| GET    | `/api/settings`          | Ready (requires bearer token) |
| PATCH  | `/api/settings/profile`  | Ready (requires bearer token) |
| PATCH  | `/api/settings/preferences` | Ready (requires bearer token) |
| PUT    | `/api/settings/avatar`   | Ready; raw JPEG/PNG/WebP, max 5 MB |
| DELETE | `/api/settings/avatar`   | Ready (requires bearer token) |

Each placeholder response includes the module's key, name and description.
Posts, scheduling, the calendar, delivery status, retries and the background
publishing worker are documented in [`docs/posts.md`](docs/posts.md).
The current autonomous-agent runtime, its worker switches, platform capability
matrix and remaining implementation phases are documented in
[`docs/autonomous-agent-architecture.md`](docs/autonomous-agent-architecture.md).

Account settings returns `{ profile, preferences }`. Preferences are timezone,
week start, default autonomy mode, publishing window and notification toggles.
Brands will inherit these defaults and may override autonomy later.

Bluesky uses AT Protocol OAuth through `@atproto/oauth-client-node`. The SDK
handles PKCE, DPoP, PAR and token refresh. Completed callbacks redirect to
`/dashboard/accounts?bluesky=connected`.

X uses OAuth 2.0 Authorization Code + PKCE. Confidential web apps use their
matching client secret; public SPA/native apps leave it empty. X does not accept
localhost callbacks, so development uses an ngrok HTTPS URL. Set
`X_OAUTH_REDIRECT_URI` to the same callback registered in the X portal:
`https://<ngrok-domain>/api/oauth/x/callback`. Completed callbacks redirect to
`/dashboard/accounts?x=connected`. `npm run dev` starts the API tunnel and
prints its public URL. Use a reserved ngrok domain if available so the callback
URL stays consistent; otherwise update both `X_OAUTH_REDIRECT_URI` and the X
developer portal with the current URL, then restart the dev command.

Both providers encrypt tokens with AES-256-GCM before Prisma storage. Tokens,
refresh tokens, client secrets and PKCE verifiers are never returned by the API.

---

## Data model

`User` is the account. It stores the profile (`name`, `avatarUrl` object key) and
account preferences (`timezone`, `weekStartsOn`, `defaultAutonomyMode`,
`publishingWindowStart`, `publishingWindowEnd`, notification toggles). Avatar
keys are converted to signed S3 URLs on read. Bluesky and X
OAuth storage is implemented through `SocialAccount`, `OAuthSession` and
`OAuthState` (which also holds the encrypted provider flow payload). `Brand` is
implemented and owned directly by
`User`; it stores identity, audience, voice, autonomy mode and the distilled AI
memory. `ContentAsset` is implemented too: metadata lives in Postgres while the
bytes live in Neon Object Storage. `Post`, `PostPublication`, `PostMedia` and
`PublishAttempt` are implemented; `PostPublication` doubles as the durable
publishing job. The remaining models are planned, owned directly by `User` (or
by `Brand`):

- `WeeklyStrategy` / `StrategySlot` — AI plan for one week.
- `ListeningMention` — brand monitoring results.
- `EngagementItem` — comments, mentions and DMs with approval state.

The agent runtime is limited to three tables: `AgentPolicy` (opt-in, limits and
learned JSON state), `AgentTask` (durable queue plus execution result) and
`AgentAction` (reviewable proposals with an embedded observation snapshot).
Metrics, observations and learned insights are stored as JSON on those rows
rather than in separate tables.

> **Migration note:** earlier migrations describe the retired business/WhatsApp
> product and are retained for history. Bluesky OAuth ships as the additive
> `20261115233000_add_bluesky_oauth` migration, which creates only the OAuth
> tables and indexes. It does not drop or modify legacy or user data. Remove the
> retired tables in a separate, reviewed cleanup migration once they are no
> longer needed.

---

## Suggested build order

Implement one module at a time. Each step keeps the server bootable and the
dashboard navigable.

1. **Settings** — profile, timezone, publishing window, autonomy and
   notification defaults. **Implemented.**
2. **Brands** — brand profile and AI memory on one Prisma model, CRUD and
   editor UI. Lives in Settings. **Implemented.**
3. **Social accounts** - Bluesky and X OAuth backends and connection UI are
   implemented; LinkedIn is next.
4. **Content library** — uploads, metadata, signed reads and library UI.
   **Implemented.**
5. **Strategies** — AI generation via `aiService`, slot review UI.
6. **Posts + publishing** — composer, scheduling, calendar, provider `publish`
   and the leased publishing worker. **Implemented for X and Bluesky text and
   images.**
7. **Listening + engagement** — ingestion, drafts, approval workflow.
8. **Analytics** — metric ingestion, normalisation, overview UI.
9. **Automation** — weekly generation and the remaining scheduled jobs. The
   publishing worker is already enabled by default.

Keep the shared contracts in sync as each module gains its API.

---

## Environment variables

### Server

| Variable              | Required | Purpose                                   |
| --------------------- | -------- | ----------------------------------------- |
| `DATABASE_URL`        | Yes      | Neon PostgreSQL connection string         |
| `NEON_AUTH_BASE_URL`  | Yes      | Managed Better Auth base URL              |
| `NEON_AUTH_JWKS_URL`  | No       | JWKS override                             |
| `WEB_ORIGIN`          | No       | Allowed CORS origins (comma-separated)    |
| `PORT`                | No       | API port (default `4000`)                 |
| `HOST`                | No       | Bind address (default `0.0.0.0`)          |
| `TOKEN_ENCRYPTION_KEY`| Yes      | Base64/hex 32-byte AES-256-GCM key        |
| `BSKY_OAUTH_SCOPE`    | No       | OAuth scopes; defaults to `atproto transition:generic` |
| `X_CLIENT_ID`         | X only   | X OAuth 2.0 client ID                     |
| `X_CLIENT_SECRET`     | X only   | Matching secret for confidential apps; omit for public PKCE apps |
| `X_OAUTH_REDIRECT_URI`| X only   | Public HTTPS callback matching the X portal |
| `AGENT_RUNTIME_ENABLED` | No | Starts the durable observation and analysis worker (default `true`) |
| `LISTENING_WORKER_ENABLED` | No | Starts keyword listening for opted-in brands (default `true`) |
| `LISTENING_WORKER_INTERVAL_MS` | No | Listening poll interval in milliseconds |
| `X_OAUTH_SCOPE`       | No       | X scopes; defaults to `tweet.read tweet.write media.write users.read offline.access` |
| `AVATAR_S3_BUCKET`    | Yes      | Private S3 bucket for avatar images       |
| `AWS_REGION`          | Yes      | S3 region                                 |
| `AWS_ENDPOINT_URL_S3` | No       | Neon storage endpoint; omit for native AWS |
| `AWS_ACCESS_KEY_ID`   | Yes      | S3 credential (prefer workload identity)  |
| `AWS_SECRET_ACCESS_KEY` | Yes    | S3 secret (prefer workload identity)      |
| `LOG_LEVEL`           | No       | `debug`, `info`, `warn`, `error`          |
| `PUBLISH_WORKER_ENABLED` | No    | Start the in-process publishing poller (default `true`) |
| `PUBLISH_WORKER_INTERVAL_MS` | No | Poll interval in ms, 5000–300000 (default `15000`) |

### Client

| Variable             | Required | Purpose                                |
| -------------------- | -------- | -------------------------------------- |
| `VITE_NEON_AUTH_URL` | Yes      | Neon Auth base URL                     |
| `VITE_API_URL`       | No       | Remote API base URL; Vite proxy by default |

Neon Object Storage values can be pulled onto disk with:

```bash
neon env pull --project-id <project-id> --branch production \
  --service object-storage --file server/.env
```

Bluesky OAuth variables are read by the API. Future AI and other platform keys
remain documented and commented out in `server/.env.example`.
#   a l y p h  
 