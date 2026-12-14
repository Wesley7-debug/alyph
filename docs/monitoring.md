# Monitoring, keep-alive and worker health

Alyph runs its background workers inside the API process. That makes a simple
"is the process running?" check insufficient: a worker can be alive while its
loop is stuck, its queue is backing up, or its last jobs are failing. The
monitoring system therefore combines:

- an external keep-alive request every 10 minutes;
- durable worker heartbeats in the existing Neon PostgreSQL database;
- a verification pass after every keep-alive ping;
- an admin-only dashboard with auto-refresh, alerts and a timeline.

No additional database, queue or worker process is required.

## What is monitored

| Key | Actual execution model | Health signal |
| --- | --- | --- |
| `posts.publish` | In-process polling loop plus the durable `PostPublication` queue | Sweep heartbeat, per-publication success/failure, due backlog |
| `strategies.autopilot` | In-process interval loop | Sweep heartbeat and per-brand failures |
| `social.listening` | In-process interval loop | Sweep heartbeat and per-brand failures |
| `agent.runtime` | In-process interval loop | Sweep heartbeat |
| `agent.observe` | Leased `AgentTask` kind | Task start/success/failure and pending count |
| `agent.discover` | Leased `AgentTask` kind | Task start/success/failure and pending count |
| `agent.analyze` | Leased `AgentTask` kind | Task start/success/failure and pending count |
| `social.engagement` | Implemented sweep, not scheduled | Shown as stopped until scheduled |
| `content.recycle` | Not implemented | Shown as stopped |
| `analytics.refresh` | Not implemented | Shown as stopped |

The dashboard also shows queue depth for `PostPublication` and `AgentTask`,
including the oldest pending job. A worker is never marked healthy only because
the API process exists: it must have a recent heartbeat or a completed job, and
a stale queue can degrade its status.

## Environment variables

Set these in `server/.env` locally and in the Render service environment:

```dotenv
# Required for the external keep-alive endpoint. Generate with:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
KEEP_ALIVE_TOKEN="replace-with-a-long-random-secret"

# Optional. Defaults to 10 minutes; keep this below Render Free's 15-minute
# idle timeout so late pings can be detected with margin.
KEEP_ALIVE_INTERVAL_MS="600000"
```

`KEEP_ALIVE_TOKEN` must be at least 16 characters. If it is empty, the endpoint
returns `503 KEEP_ALIVE_NOT_CONFIGURED` instead of exposing an unauthenticated
route. The token is never sent to the browser.

The existing worker switches still control what is monitored:

```dotenv
PUBLISH_WORKER_ENABLED="true"
LISTENING_WORKER_ENABLED="true"
AGENT_RUNTIME_ENABLED="true"
```

Disabled workers appear as `STOPPED` with an explanation.

## External scheduler

Render Free sleeps after about 15 minutes without traffic. An internal timer
cannot prevent that, so configure a free external scheduler such as
[cron-job.org](https://cron-job.org):

1. Create a job that runs every 10 minutes. A 15-minute cadence has no margin
   against Render Free's 15-minute idle spin-down threshold.
2. Method: `GET`.
3. URL: `https://YOUR-API.onrender.com/api/health/keep-alive`.
4. Add a request header:
   - `Authorization: Bearer <KEEP_ALIVE_TOKEN>`, or
   - `x-keep-alive-token: <KEEP_ALIVE_TOKEN>`.
5. Enable the job and check its history after the first run.

The endpoint performs only one durable insert and returns JSON immediately. The
worker verification runs afterwards, off the request path, so a slow database
cannot make the scheduler time out.

The application does not ping itself: the request must come from an external
scheduler or monitor. A ping makes an inbound request and keeps a Free web
service active when it arrives in time, but it is not an uptime guarantee.
Render says Free services can restart at any time and positions Free for testing,
not production. For a three-month unattended account run, use a paid, always-on
web service and keep the external monitor for alerting rather than relying on
it to prevent sleep.

## Admin access

The dashboard is available at:

```text
/dashboard/admin/monitoring
```

It is visible in navigation only for addresses in the server's `ADMIN_EMAILS`
allowlist. The API checks the same allowlist with `requireAdmin`, so hiding the
link is not the security boundary. `ADMIN_EMAILS` is a comma-separated list of
verified email addresses; matching is case-insensitive. Keep this separate from
`FREE_ACCESS_EMAILS`, which controls billing access.

Set `ADMIN_EMAILS` on the API deployment and restart it. The local development
environment in `server/.env` is configured with the two existing addresses.
The dashboard path remains `/dashboard/admin/monitoring`.

The admin page auto-refreshes every 15 seconds and includes a manual
**Run health check** button.

## API surface

### Public keep-alive

```http
GET /api/health/keep-alive
Authorization: Bearer <KEEP_ALIVE_TOKEN>
```

Response: `200 OK` with an empty body.

The endpoint deliberately returns no data so cron providers with strict response
size limits cannot disable the job. The ping is recorded and worker health is
verified in the background after the response is sent.

### Admin monitoring

```http
GET  /api/admin/monitoring
POST /api/admin/monitoring/verify
```

Both routes require a signed-in user with `isAdmin = true`. The overview returns
the overall status, keep-alive statistics, every registered worker, live queue
counts, active alerts, the latest health check and the recent timeline.

## Data model

The migration `20261205120000_add_monitoring` adds:

- `KeepAlivePing` — every external ping and its verification result;
- `WorkerHeartbeat` — durable current state for each logical worker;
- `MonitoringCheck` — each verification pass and its counts;
- `MonitoringEvent` — append-only timeline for heartbeats, failures, recoveries
  and keep-alive events.

The migration `20261205121000_add_agent_runtime` adds the agent tables that were
present in the Prisma schema but missing from the migration history. This is
required by the monitoring queue queries and by the existing agent runtime.

The migration `20261205122000_reduce_agent_tables` keeps only the three durable
agent tables: `AgentPolicy`, `AgentTask` and `AgentAction`. Observations, metric
samples and learned insights are now JSONB state on those rows, so monitoring
and the agent no longer depend on separate observation, metric or memory tables.

## Alerts and recovery

The dashboard derives active alerts from:

- workers with repeated failures or stale heartbeats;
- publishing backlog older than 5 minutes (warning) or 30 minutes (error);
- agent task backlog older than 15 minutes (warning) or 60 minutes (error);
- missing or late external pings;
- a failed verification pass.

Recovery stays conservative. Monitoring never creates a duplicate job, and a
restart is only triggered when a durable heartbeat proves that an enabled
in-process loop is stalled:

- a heartbeat row is `STOPPED` or missing, or
- no heartbeat exists for more than three expected intervals while no job is
  currently in flight.

After a keep-alive ping, the API verifies worker heartbeats, records a
`WORKER_RESTART` monitoring event, and then stops and starts the in-process
loops. The cooldown is `KEEP_ALIVE_INTERVAL_MS` (default 10 minutes) and is
stored as that event, so a process restart cannot bypass it. Disabled workers
and task rows with no work are never recovery candidates. A verification that
cannot complete (for example, the database is unreachable) never triggers a
restart.

Existing safety mechanisms remain in charge of the data itself:

- `PostPublication` uses atomic claims, leases and `NEEDS_REVIEW` for ambiguous
  provider calls;
- `AgentTask` uses leases, per-brand concurrency keys and retry limits;
- publishing and agent operations are idempotent or explicitly require review.

If a worker is marked failed, inspect its last error and the queue first. Queue
and task failures are usually recovered through their lease/retry path rather
than by re-enqueueing the same work.

### What resumes after an API restart or deploy

| Work | Stored state | Restart behavior |
| --- | --- | --- |
| Scheduled post delivery | `PostPublication` rows in Neon | The publisher starts with an immediate sweep. Pending due jobs are claimed again. A `PUBLISHING` lease older than five minutes is changed to `NEEDS_REVIEW`, because the provider might already have accepted the post; it is not automatically sent again. |
| Agent observe/discover/analyze | `AgentTask` rows in Neon | The agent starts with an immediate sweep. An expired five-minute lease returns to `PENDING` if attempts remain; exhausted tasks become `FAILED`. Tasks are deduplicated and serialized per brand. |
| Listening and weekly Autopilot | Policy and sync/strategy rows in Neon; polling timers in the API process | The intervals restart and each worker sweeps immediately. Listening checks due time and recent in-flight syncs. Weekly strategy generation checks the persisted week/strategy so a restart does not create a second weekly plan. |
| Keep-alive pings and monitoring | Ping, heartbeat, check and event rows in Neon | The external scheduler continues independently. After the API restarts, its next ping runs a fresh health check; prior history remains in Neon. |

The workers are in the web service, not a separate Render Background Worker.
They only run while that API process is running. The PostgreSQL queues survive
process replacement; the timers and active network calls do not. Render deploys
send a termination signal, and the server asks workers to stop before closing.
If a task exceeds the server's ten-second shutdown grace period, its persisted
lease/recovery behavior above applies.

## Verification commands

From the repository root:

```bash
npm run typecheck -w @alyph/shared
npm run typecheck -w @alyph/server
npm run typecheck -w @alyph/client
npm run build -w @alyph/server
npm run build -w @alyph/client
```

From `server/`:

```bash
npm run db:deploy
```

To exercise the monitoring service directly during development, start the API
with `KEEP_ALIVE_TOKEN` set and call:

```bash
curl -H "Authorization: Bearer $KEEP_ALIVE_TOKEN" \
  http://localhost:4000/api/health/keep-alive
```

Then inspect the admin overview through the dashboard or an authenticated
request to `/api/admin/monitoring`.
