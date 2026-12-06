# Posts, Scheduling and Publishing

This document covers the Posts API, the unified calendar, the durable publishing
queue and the in-process worker.

## Data model

A `Post` is the logical content unit. It owns:

- `brandId` (the user's single brand) and `userId`;
- the shared `body`;
- ordered `PostMedia` rows pointing at content-library assets;
- one `PostPublication` per selected social account;
- an optional UTC `scheduledFor` and the IANA `scheduledTimezone`.

A `PostPublication` is one account's delivery. It stores the platform snapshot
(`platform`, `accountHandle`), an optional `bodyOverride`, delivery status,
attempt counters, provider error fields and the external post id/URL. The
publication row is also the durable publishing job: its status, retry time and
worker lease live here.

`PostMedia` references private content-library assets. Deleting a content asset
that is attached to a post returns `409 CONTENT_IN_USE`.

`PublishAttempt` is the audit trail for provider calls. Each claim increments
`PostPublication.attempts` and creates an attempt row with the same number.

## API routes

All routes require `Authorization: Bearer <Neon Auth JWT>` and are scoped to the
authenticated user.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/posts` | List posts with optional filters and cursor pagination |
| `POST` | `/api/posts` | Create a draft |
| `GET` | `/api/posts/:postId` | Read one post with signed media previews |
| `PATCH` | `/api/posts/:postId` | Edit a draft or cancelled post |
| `DELETE` | `/api/posts/:postId` | Delete a draft or cancelled post |
| `POST` | `/api/posts/:postId/schedule` | Schedule or reschedule a post |
| `POST` | `/api/posts/:postId/cancel` | Cancel a scheduled post |
| `GET` | `/api/posts/calendar` | Read scheduled and published posts in a time range |
| `POST` | `/api/publishing/posts/:postId/retry` | Re-queue failed or ambiguous deliveries |

### Create a draft

```http
POST /api/posts
Content-Type: application/json

{
  "brandId": "cuid",
  "body": "Launch day is here.",
  "mediaAssetIds": ["asset-cuid"],
  "publications": [
    { "socialAccountId": "account-cuid" },
    {
      "socialAccountId": "account-cuid-2",
      "body": "Launch day is here. Follow along!"
    }
  ]
}
```

`publications` may be empty while drafting. `mediaAssetIds` are content-library
asset ids in display order. A publication `body` of `null` or omitted means
“use the post body”; an empty string is a deliberate empty override for a
media-only post.

The response is a full `Post` with signed media previews and each publication's
delivery status.

### Edit and delete

`PATCH /api/posts/:postId` accepts any of `brandId`, `body`, `mediaAssetIds`
and `publications`. Omitted fields are unchanged. Replacing `mediaAssetIds`
replaces the ordered media set; replacing `publications` reconciles targets
while preserving the publication rows that remain.

Only `DRAFT` and `CANCELLED` posts can be edited or deleted. A scheduled post
must be cancelled first. Publishing, published, partial and failed posts are
immutable authoring records; use retry for failed deliveries.

### Schedule, reschedule and cancel

```http
POST /api/posts/:postId/schedule
Content-Type: application/json

{
  "scheduledFor": "2026-11-24T09:00:00.000Z",
  "timezone": "Africa/Lagos"
}
```

- `scheduledFor` is stored in UTC. It must be in the future.
- `timezone` is an IANA identifier. When omitted, the user's saved timezone is
  used.
- The post must have at least one target, text or media, and every target
  account must be publish-ready (connected, publishing enabled, provider
  registered, session present and write scope granted).
- Rescheduling resets `CANCELLED` deliveries to `PENDING`. It is rejected once
  a delivery has started publishing.
- All selected accounts share one schedule in this version.

```http
POST /api/posts/:postId/cancel
```

Cancellation is only allowed while the post is `SCHEDULED`. The post becomes
`CANCELLED` and pending deliveries become `CANCELLED`. The worker will not pick
them up. If publishing has already started, cancellation returns `409`.

### Calendar

```http
GET /api/posts/calendar?from=2026-11-01T00:00:00.000Z&to=2026-12-01T00:00:00.000Z&platform=x
```

`from` and `to` are required ISO timestamps with a maximum range of 370 days.
The response is a `CalendarPost[]` ordered by `scheduledFor`. It includes
`SCHEDULED`, `PUBLISHING`, `PUBLISHED`, `PARTIAL`, `FAILED` and
`NEEDS_REVIEW` posts; drafts and cancelled posts are excluded.

The client converts the visible calendar grid into timezone-aware UTC bounds and
groups posts by day in the user's saved timezone.

## List filters

`GET /api/posts` accepts:

| Query | Values |
| --- | --- |
| `status` | `DRAFT`, `SCHEDULED`, `PUBLISHING`, `PUBLISHED`, `PARTIAL`, `FAILED`, `NEEDS_REVIEW`, `CANCELLED` |
| `brandId` | accepted for API compatibility; users have one brand |
| `platform` | `x`, `bluesky`, `linkedin`, `instagram`, `tiktok`, `youtube` |
| `from`, `to` | ISO timestamps matched against `scheduledFor` |
| `limit` | `1`–`100`, default `50` |
| `cursor` | post id from the previous `nextCursor` |

The response is `{ "items": PostSummary[], "nextCursor": string | null }`.
`PostSummary` is lightweight: brand name, text preview, status, schedule,
media count and per-publication status/links.

## Validation

- Brand, accounts and content assets must belong to the authenticated user.
- A post can target up to three accounts for now (one per platform).
- Each account can appear once.
- Up to four media assets can be attached.
- The shared body is limited to 3000 characters.
- The effective text for each target must fit its platform limit:
  X 280, Bluesky 300, LinkedIn 3000.
- Text is trimmed; an empty draft is allowed, but scheduling requires text or
  media plus at least one ready account.

## Publishing worker

The worker lives in `server/src/workers/posts-publish.worker.ts` and starts with
the API through `startWorkers()`. It polls the durable queue on an interval.

### Claim and lease

1. Recover stale leases. A delivery left in `PUBLISHING` longer than five
   minutes is marked `NEEDS_REVIEW`; it is never retried automatically because
   the provider may already have accepted it.
2. Find due `PENDING` deliveries whose post is scheduled at or before now and
   is not draft, cancelled or fully published.
3. Claim each row atomically with a conditional `updateMany`:
   `PENDING` → `PUBLISHING`, set `lockedAt`/`lockedBy`, increment `attempts`.
   Multiple API processes are safe because only one claim succeeds.
4. Set the logical post to `PUBLISHING` when it was schedulable.

Before calling a provider the worker re-checks the post status and schedule, so
a cancellation or reschedule that races with a claim is released rather than
published early.

### Provider call

- The effective text is `PostPublication.bodyOverride ?? Post.body`.
- Media bytes are loaded from private object storage with
  `readContentObject()`. Providers upload the bytes themselves; signed URLs are
  never sent to X or Bluesky.
- `PublishInput` carries `userId`, `accountId`, text, media and the
  publication's unique `idempotencyKey`.
- A `PublishAttempt` row is created before the call and completed with
  `SUCCEEDED`, `RETRYING`, `FAILED` or `NEEDS_REVIEW`.

### Result policy

- Success: publication becomes `PUBLISHED` with external id/URL and publish
  time.
- Definitive transient failure: publication returns to `PENDING` with a
  provider retry delay or exponential backoff (1, 5 and 15 minutes). It retries
  until `maxAttempts`.
- Non-retryable failure: publication becomes `FAILED` with the provider code and
  message.
- Ambiguous failure (network timeout, unknown create outcome) or an unexpected
  worker error: publication becomes `NEEDS_REVIEW`. The platform should be
  checked before the user manually retries.
- The post status is derived from all deliveries: `PUBLISHED` when all
  succeed, `PARTIAL` when some succeed and some fail, `NEEDS_REVIEW` for
  ambiguity, `FAILED` when all fail, and `PUBLISHING` while work remains.

### Manual retry

`POST /api/publishing/posts/:postId/retry` re-queues `FAILED` and
`NEEDS_REVIEW` deliveries. It preserves the attempt audit history, raises
`maxAttempts` by three and sets the post due immediately. It is rejected when
the post is already being retried.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `PUBLISH_WORKER_ENABLED` | `true` | Start the in-process publishing poller |
| `PUBLISH_WORKER_INTERVAL_MS` | `15000` | Poll interval; 5000–300000 ms |

Disable the worker only when another process owns the queue or during
maintenance. Multiple processes with the worker enabled are supported.

## Provider support

X and Bluesky are registered at startup by
`server/src/integrations/social-platforms/providers/register.ts`. Both currently publish text and
up to four images. Video is intentionally deferred. X live publishing requires
`tweet.write` (and `media.write` for media) on the app and on the connected
account; existing X accounts must be reconnected after the scope changes.

Check registration without making network calls:

```bash
npm run test:providers -w @alyph/server
```

## Remaining follow-ups

- LinkedIn OAuth, account mapping and publishing.
- Video publishing for X and Bluesky.
- Live X and Bluesky verification against real accounts.
- A dedicated queue view and notification delivery for failures.
