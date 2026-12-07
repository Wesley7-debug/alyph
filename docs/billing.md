# Polar billing setup

The app uses Polar hosted checkout and customer portal sessions. Subscription access is granted only after a signed Polar subscription webhook updates the local Neon database; the browser's return URL never grants paid access.

## Create products in Polar

Create two recurring USD monthly products and copy their product IDs:

- Alyph Monthly: **$5 every month**
- Alyph Pro: **$19 every month**

For development, use Polar sandbox products and set `POLAR_SERVER=sandbox`. For production, use production products and set `POLAR_SERVER=production`. Do not mix sandbox product IDs with the production API.

Set these server environment variables in Render (or the local server environment):

- `POLAR_SERVER`: `sandbox` or `production`
- `POLAR_ACCESS_TOKEN`: organization token with checkout and customer-session write access
- `POLAR_MONTHLY_PRODUCT_ID`: monthly product UUID
- `POLAR_PRO_PRODUCT_ID`: Pro product UUID
- `POLAR_WEBHOOK_SECRET`: signing secret for the webhook endpoint

The frontend does not receive any Polar secret or token.

## Add the webhook

Register this URL in the matching Polar environment:

```text
https://<server-host>/api/webhooks/polar
```

Subscribe to `subscription.created`, `subscription.updated`, `subscription.active`, `subscription.canceled`, `subscription.uncanceled`, `subscription.revoked`, `subscription.past_due`, `subscription.cycled`, `subscription.paused`, and `subscription.resumed`. Use Polar's raw webhook format and the API version matching the SDK's `2026-10` webhook types. Copy the endpoint secret to `POLAR_WEBHOOK_SECRET`.

The handler reads the raw request body before JSON parsing, verifies the Polar signature, deduplicates by `webhook-id`, and commits the delivery receipt, subscription state, and audit row in one transaction. Failed processing rolls back the receipt so Polar retries can be applied. Subscription updates are ordered by Polar's `modified_at` timestamp so a late delivery does not overwrite newer state. Audit records contain event types and billing metadata, not card data or full webhook bodies.

Checkout requests use a per-account database idempotency key and a short-lived database lease. If the server stops after Polar creates a checkout but before its URL is saved, a retry looks up the open Polar checkout by the stored attempt ID in metadata and reuses it. This avoids relying on an undocumented Polar idempotency header.

## Plans and limits

Current launch limits are defined in `server/src/features/billing/billing.plans.ts`:

| Plan | Price | Posts created/month | Listening keywords | Connected accounts |
| --- | ---: | ---: | ---: | ---: |
| Free | $0 | 10 | 3 | 1 |
| Monthly | $5/month | 100 | 40 | 5 |
| Pro | $19/month | 500 | 100 | 5 |

The API enforces these limits for post creation, strategy-to-post creation, listening keywords, and X/Bluesky account connections. Change the centralized plan definitions and matching pricing UI together if the free allowance should differ.

## Database deployment

Billing tables are added in `server/prisma/migrations/20261207120000_polar_billing/migration.sql`. Deploy the migration with the existing Prisma deployment command before enabling checkout:

```text
npm run db:deploy
```

The Billing section under Settings is intentionally paused for the current test phase and shows a coming-soon panel, so it makes no billing API calls. The server-side module, entitlement checks, webhook, and migration are already in place. When the UI is switched on it can show current plan, limits and usage, billing activity, checkout status, and a Polar customer portal link. Polar handles card entry, invoices, and transactional payment receipts. A successful checkout redirect only starts a status refresh; the signed webhook remains authoritative.

## Complimentary access (time-boxed test)

A short allowlist of verified emails can receive a paid plan without checkout. This is intentionally environment-only, so a design-partner test can be granted and revoked without a database migration or a fake subscription row.

Set these on the server:

```text
FREE_ACCESS_EMAILS="alyph@gmail.com,eugenefidelis573@gmail.com"
FREE_ACCESS_UNTIL="2027-03-07T23:59:59.000Z"
FREE_ACCESS_PLAN="pro"
```

- Emails are matched case-insensitively against the verified Neon Auth email on the local `User` row.
- `FREE_ACCESS_PLAN` is `monthly` or `pro` and defaults to `pro`.
- When `FREE_ACCESS_UNTIL` passes, the same accounts fall back to the normal billing state automatically. Remove an email to revoke access immediately.
- Complimentary users bypass plan limits and see a `complimentary` status from `GET /api/billing`. Checkout is rejected with `409 COMPLIMENTARY_ACCESS_ACTIVE` while the grant is active.
- The allowlist works even when Polar is not configured, so a test can run before payments are switched on.

