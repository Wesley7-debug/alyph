# Alyph

**Run your business on WhatsApp.**

Alyph is a WhatsApp-first workspace for small businesses: one shared inbox, customer context, reusable templates, and a live dashboard. This repository is a production-leaning starter that runs locally with zero external services and switches to the real WhatsApp Cloud API when you add Meta credentials.

---

## What is included

- **Vite + React + TypeScript** web app with Tailwind CSS, React Router, TanStack Query and Sonner.
- **Express + TypeScript API** with Zod validation, JWT auth in an httpOnly cookie, Helmet, CORS, rate limiting and structured error handling.
- **Prisma + SQLite** data layer with a multi-tenant schema (users, businesses, memberships, contacts, conversations, messages, templates, WhatsApp accounts).
- **WhatsApp Cloud API integration**: webhook verification, signature checking, inbound message persistence, delivery status updates and outbound text messages.
- **Demo mode**: the inbox, sending and dashboard all work without Meta credentials. Messages are simulated and clearly labelled.
- **Seed data**: a demo workspace with customers, conversations and templates.
- Shared TypeScript contracts in `packages/shared`.

---

## Quickstart

Requirements: **Node.js 20.19+** (22 or 24 recommended) and npm.

```bash
cd alyph
npm install
npm run setup
npm run dev
```

- Web: <http://localhost:5173>
- API health: <http://localhost:4000/api/health>
- Demo login: `demo@alyph.app` / `alyph1234`

`npm run setup` copies `apps/api/.env.example` to `apps/api/.env`, creates the SQLite database and seeds the demo workspace. It is safe to run more than once.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the API and web app together |
| `npm run dev:api` | API only, with watch mode (`tsx`) |
| `npm run dev:web` | Web app only (Vite) |
| `npm run build` | Type-checks and builds the API and web app |
| `npm run typecheck` | Type-checks both apps |
| `npm run setup` | Creates `.env`, pushes the schema, seeds demo data |
| `npm run db:push` | Syncs `prisma/schema.prisma` to SQLite |
| `npm run db:seed` | Seeds demo data (idempotent) |
| `npm run db:reset` | Drops and recreates the database, then seeds |
| `npm run db:studio` | Opens Prisma Studio |

---

## Project structure

```text
alyph/
├─ apps/
│  ├─ api/                    Express + TypeScript API
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma     Data model
│  │  │  └─ seed.ts           Demo workspace
│  │  └─ src/
│  │     ├─ lib/              Prisma, JWT, cookies, serializers, helpers
│  │     ├─ middleware/       Auth, tenant scoping, error handling
│  │     ├─ routes/           Auth, businesses, contacts, conversations,
│  │     │                    templates, dashboard, WhatsApp webhook
│  │     ├─ services/         WhatsApp Cloud API + conversation queries
│  │     ├─ app.ts            Express app assembly
│  │     └─ index.ts          Server bootstrap + graceful shutdown
│  └─ web/                    Vite + React + TypeScript
│     └─ src/
│        ├─ components/       Layout, auth shell, reusable UI
│        ├─ context/          Auth + active workspace
│        ├─ lib/              API client, formatters, constants
│        └─ pages/            Login, register, dashboard, inbox, contacts,
│                             templates, settings
├─ packages/
│  └─ shared/                 Shared TypeScript types and constants
├─ scripts/setup.mjs
└─ package.json               npm workspaces + root scripts
```

---

## How it works

### Auth and tenancy

- Registration creates a user, a business, an `OWNER` membership and a demo WhatsApp account in one transaction.
- Sessions are signed JWTs stored in an **httpOnly, SameSite=Lax cookie**. In development the web app proxies `/api` to `http://localhost:4000`, so cookies are first-party.
- Every tenant-scoped request sends an `X-Business-Id` header. The API verifies membership before touching data, so one user can belong to multiple businesses.
- Roles are `OWNER`, `ADMIN` and `AGENT`. Business settings and WhatsApp credentials require owner/admin.

### WhatsApp message flow

**Inbound**

1. Meta calls `GET /api/webhooks/whatsapp` to verify the webhook token.
2. Meta posts message events to `POST /api/webhooks/whatsapp`.
3. If `WHATSAPP_APP_SECRET` is set, the API verifies `X-Hub-Signature-256`.
4. The handler resolves the business by `phone_number_id`, upserts the contact, opens/increments the conversation and stores the message. Duplicate deliveries are ignored by `waMessageId`.
5. Delivery/read/failed statuses update the stored message.

**Outbound**

1. An agent sends a message from the inbox.
2. The API calls `POST https://graph.facebook.com/{version}/{phoneNumberId}/messages`.
3. The message is stored with its WhatsApp message ID and the conversation is updated.

**Demo mode**

If no phone number ID or access token is configured (or `WHATSAPP_DEMO_MODE=true`), outbound messages are logged and stored with a local ID instead of calling Meta. This makes the whole product explorable offline.

### Database

SQLite keeps local setup friction low. Status fields are strings validated by Zod and typed through `packages/shared`, so moving to PostgreSQL is mostly a datasource change plus migrations. See the production checklist below.

---

## Connecting WhatsApp Cloud API

1. Create a Meta app at <https://developers.facebook.com> and add the **WhatsApp** product.
2. In the WhatsApp setup panel, note the **Phone number ID**, **WhatsApp Business Account ID** and a permanent access token.
3. In Alyph, open **Settings → WhatsApp connection**, paste the values and save. Set a webhook verify token (the seeded default is `alyph-dev-verify-token`).
4. Expose the API publicly while developing, for example:

   ```bash
   npx ngrok http 4000
   ```

5. In the Meta webhook configuration use:

   ```text
   Callback URL: https://<your-tunnel>/api/webhooks/whatsapp
   Verify token: <the token from Settings>
   ```

6. Subscribe to the **messages** webhook field.
7. Add `WHATSAPP_APP_SECRET` to `apps/api/.env` and restart the API to enforce signature verification.

> WhatsApp only allows free-form replies within 24 hours of the customer's last message. Outside that window you need an approved template. This scaffold stores templates as drafts; submitting them to Meta is a next step.

---

## API overview

All endpoints are under `/api`. Tenant-scoped endpoints require authentication and `X-Business-Id`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness check |
| `POST` | `/auth/register` | Create user + business |
| `POST` | `/auth/login` | Start a session |
| `POST` | `/auth/logout` | Clear the session |
| `GET` | `/auth/me` | Current user + businesses |
| `GET` | `/businesses` | List my businesses |
| `POST` | `/businesses` | Create another business |
| `GET` | `/businesses/:id` | Business detail + WhatsApp status |
| `PATCH` | `/businesses/:id` | Update name/timezone |
| `PUT` | `/businesses/:id/whatsapp` | Save Cloud API credentials |
| `GET` | `/contacts` | List/search contacts |
| `POST` | `/contacts` | Create contact |
| `GET` | `/contacts/:id` | Contact detail |
| `PATCH` | `/contacts/:id` | Update contact |
| `DELETE` | `/contacts/:id` | Delete contact + conversation |
| `GET` | `/conversations` | List/filter/search conversations |
| `POST` | `/conversations` | Open a conversation for a contact |
| `GET` | `/conversations/:id` | Conversation + last 200 messages |
| `PATCH` | `/conversations/:id` | Change status |
| `POST` | `/conversations/:id/read` | Clear unread count |
| `POST` | `/conversations/:id/messages` | Send a text message |
| `GET` | `/templates` | List templates |
| `POST` | `/templates` | Create a draft template |
| `DELETE` | `/templates/:id` | Delete a template |
| `GET` | `/dashboard` | Stats, 7-day activity, recent chats |
| `GET/POST` | `/webhooks/whatsapp` | Meta verification + events |

Errors use a consistent envelope:

```json
{
  "error": {
    "message": "A contact with that WhatsApp number already exists",
    "code": "CONTACT_EXISTS"
  }
}
```

---

## Environment

Copy `apps/api/.env.example` to `apps/api/.env` (or let `npm run setup` do it).

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `file:./dev.db` | Relative to `prisma/schema.prisma` |
| `JWT_SECRET` | dev fallback | **Required in production**, 32+ chars |
| `JWT_EXPIRES_IN` | `7d` | Session lifetime |
| `WEB_ORIGIN` | `http://localhost:5173` | CORS allowlist, comma-separated |
| `COOKIE_SECURE` | auto | `true` behind HTTPS in production |
| `WHATSAPP_VERIFY_TOKEN` | `alyph-dev-verify-token` | Webhook handshake |
| `WHATSAPP_APP_SECRET` | unset | Enables webhook signature checks |
| `WHATSAPP_API_VERSION` | `v21.0` | Graph API version |
| `WHATSAPP_DEMO_MODE` | `false` | Force simulated sends |

The web app calls `/api` by default. To point it at a different API host, copy `apps/web/.env.example` to `apps/web/.env`, set `VITE_API_URL` (for example `https://api.example.com/api`) and add the web origin to `WEB_ORIGIN`.

---

## Production checklist

This is a scaffold, not a finished SaaS. Before going live:

- **Move to PostgreSQL** for concurrency and managed backups. Change the Prisma provider, set `DATABASE_URL`, and use `prisma migrate deploy`.
- **Secrets**: set a strong `JWT_SECRET`, use HTTPS, set `COOKIE_SECURE=true`, and keep Meta tokens in a secrets manager. Encrypt `WhatsAppAccount.accessToken` at rest (application-level encryption or a KMS).
- **Queues**: send outbound messages through a job queue (BullMQ/SQS) with retries, and process webhooks asynchronously so Meta gets a fast 200. Persist raw webhook events for replay.
- **Media**: inbound image/audio/document messages are stored as placeholder text. Add object storage (S3/R2) and signed URLs.
- **Observability**: add structured logs, request IDs, error tracking (Sentry), uptime checks and metrics.
- **Security**: add per-user rate limits, CSRF protection if you move away from SameSite cookies, audit logs, and automated dependency scanning.
- **Cookies/CORS**: serve the web app and API on the same site (for example `app.example.com` and `api.example.com`) so the `SameSite=Lax` session cookie is sent. If they live on different sites, use `SameSite=None; Secure` and update CORS.
- **Teams**: add invitations, seat management, assignment rules and agent presence.
- **Templates**: submit templates to Meta, track approval status via webhooks, and support media/header components.
- **Deployment**: serve the Vite build from a CDN or the API, configure an SPA fallback to `index.html`, run the API behind a reverse proxy, and set `WEB_ORIGIN` to the deployed web origin.
- **Dependency audit**: `npm audit` reports a dev-only advisory in the Prisma 6 CLI's `deepmerge-ts` dependency; it is not part of the runtime API bundle. Revisit it when upgrading to Prisma 7+.

---

## Roadmap ideas

- Team invitations and conversation assignment
- Broadcast campaigns with approved templates
- Contact tags, segments and CSV import
- Canned replies and a knowledge-base assistant
- WhatsApp Flows and interactive buttons
- SLA timers, reporting exports and agent analytics
- Postgres + Docker Compose production profile

---

Built with care. If you extend Alyph, keep the shared contracts in `packages/shared` as the source of truth for API payloads.
