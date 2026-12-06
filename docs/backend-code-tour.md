# Backend code tour

This guide is a map for reading the existing backend. It does not propose a new architecture: follow the request or worker from its entry point, and keep business rules in the feature/service that owns them.

## The shortest useful reading order

1. [`server/src/index.ts`](../server/src/index.ts) — starts the process, checks the database, starts workers, listens for HTTP, and shuts down cleanly.
2. [`server/src/app.ts`](../server/src/app.ts) — creates Express, installs security/CORS/logging/body parsing, mounts `/api`, and installs error handling.
3. [`server/src/routes/index.ts`](../server/src/routes/index.ts) and [`server/src/features/index.ts`](../server/src/features/index.ts) — see how routes and product modules are mounted.
4. Pick one feature and trace `*.routes.ts` → `*.controller.ts` → `*.service.ts` → Prisma/integration calls → `*.serializer.ts`.
5. Read [`server/src/integrations/social-platforms/platform.types.ts`](../server/src/integrations/social-platforms/platform.types.ts) before reading any provider. This is the contract shared by orchestration and X/Bluesky implementations.
6. Read [`server/src/workers/index.ts`](../server/src/workers/index.ts), then the worker you care about. For the AI loop, continue into `src/agent/agent.scheduler.ts`, `agent.runner.ts`, and the selected handler service.
7. Read [`server/prisma/schema.prisma`](../server/prisma/schema.prisma), then the relevant model fragment in `server/prisma/models/` and migration history if you need to understand persistence.

## How an HTTP request moves

```mermaid
flowchart LR
  A[Client request] --> B[src/index.ts]
  B --> C[src/app.ts middleware]
  C --> D[src/routes/index.ts]
  D --> E[feature routes]
  E --> F[controller: parse and call]
  F --> G[service: business rules]
  G --> H[Prisma or integration]
  H --> I[serializer / response]
  C -. errors .-> J[error handler]
```

Use this responsibility split when you’re following a route:

| File | What belongs there |
| --- | --- |
| `*.routes.ts` | HTTP method/path, middleware, and handler binding |
| `*.controller.ts` | Read request fields, call validators and services, select status/response |
| `*.validators.ts` | Parse and reject malformed or out-of-range input |
| `*.service.ts` | Product rules, authorization scoped to the owner, database transactions, and integration orchestration |
| `*.serializer.ts` | Convert Prisma/provider records into API response shapes |
| `index.ts` | Export the feature router as a module mounted by `features/index.ts` |

Some older or small features don’t have every file in this pattern. Follow the actual route imports rather than assuming every folder is identical.

## Folder map

### `src/features/`: HTTP product areas

- `auth/` — identity/session-facing API. `neon-auth.service.ts` is the boundary to Neon Auth; `auth.routes.ts` and `auth.controller.ts` expose app endpoints.
- `brands/` — business profile and the owner’s `approve`/`autopilot` choice. `brands.service.ts` is especially important: changing brand Autopilot synchronizes related engagement and agent policies.
- `social-accounts/` — connected account management and X/Bluesky OAuth handoff/callback flows. Provider-specific OAuth orchestration is in `x-oauth.*` and `bluesky-oauth.*`.
- `content/` — content library and object storage. `content-storage.ts` handles storage details.
- `posts/` — post records, draft generation, scheduling and calendar API.
- `publishing/` — publishing controls exposed to the UI, including retry.
- `core/listening/` — keyword configuration, mention ingestion, analysis, and listening API.
- `core/engagement/` — inbox/recommendations, reply drafts, approval policy, publishing, and audit history. Start with `engagement.service.ts`, then follow `engagement.recommendation.service.ts`, `engagement.reply.service.ts`, and `engagement.publishing.service.ts` for an automatic reply.
- `core/strategies/` — weekly content strategy and its intelligence. `intelligence/` assembles brand context, platform constraints, performance patterns, and prompt inputs.
- `agent/` — the HTTP API for operator status/settings/actions. This is separate from the background runtime in `src/agent/` below.
- `settings/` — account-level preferences and avatar storage.
- `monitoring/` — admin-facing worker health and queue/run summaries.
- `analytics/`, `health/` — analytics module and health endpoints.
- `features/index.ts` — the registry of mounted modules. A feature not listed here won’t be mounted through the module router.

### `src/agent/`: durable AI operator runtime

This folder is not the HTTP API. It schedules and processes rows in the PostgreSQL `AgentTask` queue.

| File | Responsibility |
| --- | --- |
| `agent.worker.ts` | Interval loop and graceful stop; calls one `runAgentSweep` per tick |
| `agent.runner.ts` | Schedules due work, claims tasks, dispatches by task kind, records outcomes, and invokes retries after failures |
| `agent.scheduler.ts` | Decides whether observation, discovery, or analysis is due and enqueues deduplicated tasks |
| `agent.tasks.ts` | Queue persistence, stable dedupe keys, leases, per-brand concurrency, completion, and retry backoff |
| `agent.observation.service.ts` | Reads account mentions and post/account metrics through registered providers; stores new observations/state |
| `agent.analysis.service.ts` | Analyzes observations, creates explainable `AgentAction` proposals, and captures metric snapshots |
| `agent.learning.service.ts` | Derives/updates measured performance memory used in later planning |
| `agent.policy.ts` | Gets/creates the per-brand `AgentPolicy` and maps its stored values to shared types |
| `agent.state.ts` | Parses and safely updates JSON state stored in policy/task records |
| `agent.types.ts` | Task kinds, payload/result types, and queue timing constants |

Important distinction: `AgentAction` proposals are observable recommendations. The approval endpoint currently records approval; it does not dispatch arbitrary actions. Actual automatic replies go through Listening and Engagement. Scheduled posts go through the strategy and publishing workers.

### `src/workers/`: recurring product loops

- `workers/index.ts` starts/stops each loop according to environment switches.
- `autopilot.worker.ts` generates and plans a coming week’s strategy for brands in Autopilot.
- `posts-publish.worker.ts` claims due publications and calls the right social provider.
- `listening.worker.ts` polls opted-in brands and syncs engagement items.
- `worker.registry.ts` is an operational job catalogue; it is not the durable task queue itself.
- `worker.types.ts` names the jobs used by the catalogue.

Workers run in the API process in the current deployment. PostgreSQL is the durable source of task/publication state; process timers simply wake up and poll.

## Autopilot flow to trace

```mermaid
flowchart TD
  A[Brand settings: Autopilot] --> B[brands.service.ts synchronizes policies]
  B --> C[agent.worker.ts: AGENT_RUNTIME_ENABLED]
  B --> D[listening.worker.ts: LISTENING_WORKER_ENABLED]
  B --> E[autopilot.worker.ts and publisher: PUBLISH_WORKER_ENABLED]
  C --> F[agent.scheduler.ts enqueues observe/discover/analyze]
  F --> G[agent.runner.ts claims and dispatches]
  G --> H[observation / listening / analysis services]
  H --> I[engagement recommendation policy]
  I -->|allowed| J[reply draft and publishing service]
  I -->|review required| K[Engagement inbox]
  E --> L[weekly strategy -> PostPublication queue -> platform provider]
```

Read it in this order when debugging “why didn’t Alyph act?”:

1. `brands/brands.service.ts` — is the brand in Autopilot and are its policies enabled?
2. `config/env.ts` and `workers/index.ts` — is the needed worker enabled in this deployment?
3. `agent/agent.scheduler.ts` — was the right work due and was it enqueued?
4. `agent/agent.tasks.ts` and `agent/agent.runner.ts` — was it claimed, run, retried, or skipped?
5. For discovery/replies, `core/listening/listening.service.ts` → `engagement.recommendation.service.ts` → `engagement.reply.service.ts` → `engagement.publishing.service.ts`.
6. For posts, `core/strategies/strategies.service.ts` → `workers/autopilot.worker.ts` → `workers/posts-publish.worker.ts` → provider `publish.ts`.
7. Check `infrastructure/monitoring/worker-monitor.ts` and the Monitoring feature for worker health and queue status.

Brand approval mode still permits research and draft/recommendation work where enabled, but actual social publishing needs the relevant approval or automatic policy. “Shadow” is the agent’s internal mode name for its no-execution/proposal behavior; it is not another brand setting.

## Integrations and infrastructure

- `integrations/ai/` — shared AI task interface, provider registration, and OpenAI-compatible adapter. Features should call `aiService` with a task/context; they should not hardcode provider endpoints.
- `integrations/social-platforms/` — provider contract, registry, capability declarations, and X/Bluesky adapters. `providers/register.ts` installs adapters during app creation. `linkedin/` currently has only a placeholder adapter.
- `infrastructure/database/prisma.ts` — Prisma client; `prisma-errors.ts` maps database errors to useful app errors.
- `infrastructure/security/` — encrypted social tokens, OAuth scope helpers, and auth cookie helpers.
- `infrastructure/monitoring/worker-monitor.ts` — worker catalogue, heartbeats, job history, and health state.
- `infrastructure/logging/logger.ts` — structured logging. Avoid logging raw tokens, OAuth payloads, or private business/user content.
- `middleware/` — request logging, authentication, rate limiting, not-found and error responses.
- `config/env.ts` — parses/validates environment variables. Read this instead of assuming a local `.env` value is used by deployed workers.

## Database map

`server/prisma/schema.prisma` is the Prisma entry schema and includes model fragments from `server/prisma/models/`:

- `identity.prisma` — User, Brand and ownership.
- `social-accounts.prisma` — connected accounts and OAuth state.
- `content.prisma` — assets/library.
- `publishing.prisma` — posts and durable publication records.
- `listening.prisma` — keywords and observed mentions/analysis.
- `engagement.prisma` — inbox, recommendations, drafts/replies, policies and audit.
- `intelligence.prisma` — strategy and measured intelligence.
- `agent.prisma` — `AgentPolicy`, `AgentTask`, and `AgentAction`.
- `monitoring.prisma` — worker definitions and run health.

Schema fragments define the current model. `prisma/migrations/<timestamp>_<name>/migration.sql` records how the deployed database moved to that shape. When adding a persisted field, follow both the Prisma schema and the repository’s migration workflow.

## Suggested first reading session

If you have about an hour, read `index.ts`, `app.ts`, the two route/module indexes, then trace one read-only route such as `GET /api/brands` from `brands.routes.ts` through controller, service, and serializer. Next trace an automatic reply starting at `agent.runner.ts` and follow the Autopilot flow above. Finish with the X provider’s `publish.ts` or `reply.ts` to see the final API boundary.

As you read, ask four questions at every step: **Who called this? What data does it receive? Which policy check can stop it? Where is the outcome recorded?** Those questions reveal the control flow faster than reading every file top to bottom.
