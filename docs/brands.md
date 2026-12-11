# Brands

Alyph is one account per person and one brand per account. The brand is the
business identity Alyph plans, writes and reports for, and it keeps everything
the AI needs on a single record:

- **Profile**: name, description, industry, audience, voice, personality and
  autonomy mode.
- **AI memory**: a distilled summary, content pillars and brand values that
  every AI prompt can include.

The data model has two tables: `User` and `Brand`. AI memory lives on `Brand`
rather than in a separate `BrandMemory` table, so loading a brand is one query.

## Current status

| Area | Status |
| --- | --- |
| Brand CRUD | Implemented, one per user |
| AI memory (summary, pillars, values) | Implemented on `Brand` |
| Structured brand intelligence | Implemented in `BrandIntelligence`, derived then AI-enriched |
| Autonomy per brand | Stored and editable (`approve`, `autopilot`) |
| Brand ↔ social account attachment | Not needed: accounts share the user scope |
| Personality-led content and replies | Used in strategy and reply prompts |

## Code map

| Area | Location |
| --- | --- |
| Routes | `server/src/features/brands/brands.routes.ts` |
| Controllers | `server/src/features/brands/brands.controller.ts` |
| Service | `server/src/features/brands/brands.service.ts` |
| Validation | `server/src/features/brands/brands.validators.ts` |
| Serializer | `server/src/features/brands/brands.serializer.ts` |
| Brand intelligence | `server/src/features/brands/intelligence/brand-intelligence.service.ts` |
| Shared contracts | `shared/src/brands.ts`, `shared/src/intelligence.ts` |
| Prisma models | `server/prisma/schema.prisma` |
| Migrations | `server/prisma/migrations/20261119120000_add_brands/`, `20261119130000_merge_brand_memory/` |
| Brands settings panel | `client/src/features/brands/BrandsSettings.tsx` |
| Profile form | `client/src/features/brands/components/BrandForm.tsx` |
| Memory form | `client/src/features/brands/components/BrandMemoryForm.tsx` |
| Editor shell | `client/src/features/brands/components/BrandEditor.tsx` |
| Frontend API | `client/src/features/brands/brands-api.ts` |
| Frontend queries/mutations | `client/src/features/brands/useBrands.ts` |

## Data model

### `Brand`

- `userId` → `User.id`, unique, cascade on user deletion. A user cannot own a
  second brand, enforced by both the service and the database.
- `name` is required (1–80 characters). A single brand per user does not need
  name uniqueness.
- `description` defaults to an empty string (max 2,000 characters).
- `industry` (max 80), `audience` (max 500) and `voice` (max 500) are optional
  text fields.
- `personality` (max 1,000) describes the brand's character, interests and
  suitable non-sales topics. It is not an owner biography.
- `autonomyMode` defaults to `approve`; values are validated in shared
  TypeScript rather than a database enum.
- `summary` defaults to an empty string (max 2,000 characters).
- `pillars` and `values` are Postgres text arrays. Each item is trimmed,
  de-duplicated case-insensitively, limited to 80 characters, and capped at 12
  items.
- `updatedAt` doubles as the memory version shown in the editor.

### `BrandIntelligence`

A one-to-one extension of `Brand` that stores the structured editorial profile
used by strategy and reply generation: voice, beliefs, disagreements, humour,
vocabulary, confidence, audience psychology, differentiation, topic boundaries
and anti-patterns. `profile` is validated JSON so new dimensions can be added
without a destructive migration. The row is fingerprinted against the source
brand fields and expires after 14 days. AI enrichment is best-effort; a provider
failure leaves the deterministic baseline valid.

### Migration history

`20261119120000_add_brands` created `Brand` and a 1:1 `BrandMemory` table.
`20261119130000_merge_brand_memory` copied every memory row into `Brand` and
dropped the side table. `20261123130000_one_brand_per_user` made
`Brand.userId` unique and removed the old per-user name index, so the one-brand
invariant is enforced at the database level.

## API routes

All routes require `Authorization: Bearer <Neon Auth JWT>` and operate only on
brands owned by the authenticated user.

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| `GET` | `/api/brands` | — | `200 Brand[]` (zero or one item) |
| `POST` | `/api/brands` | `BrandInput` | `201 Brand` |
| `GET` | `/api/brands/:brandId` | — | `200 Brand` |
| `GET` | `/api/brands/:brandId/intelligence` | — | `200 BrandIntelligence \| null` |
| `POST` | `/api/brands/:brandId/intelligence/refresh` | — | `200 BrandIntelligence` |
| `PATCH` | `/api/brands/:brandId` | `BrandUpdateInput` | `200 Brand` |
| `DELETE` | `/api/brands/:brandId` | — | `204 No Content` |

`BrandInput`:

```json
{
  "name": "Northwind Studio",
  "description": "Brand and product photography for independent shops.",
  "industry": "Creative services",
  "audience": "Shop owners who need consistent visuals.",
  "voice": "Warm, practical, never salesy.",
  "personality": "Curious, playful and community-minded; loves local food, design and weekend projects.",
  "autonomyMode": "approve",
  "summary": "A one-paragraph positioning statement.",
  "pillars": ["Behind the scenes", "Customer stories"],
  "values": ["Clarity", "No fear-based marketing"]
}
```

`POST` requires `name`; everything else is optional and defaults to an empty
string or empty list. `PATCH` accepts any subset of the same fields — profile
and memory fields share the endpoint — and rejects an empty update.

Errors:

- `400 VALIDATION_ERROR` — bad body, unknown autonomy mode, an empty `PATCH`, or
  an out-of-range list/field.
- `404 BRAND_NOT_FOUND` — the brand does not exist or belongs to another user.
- `409 BRAND_ALREADY_EXISTS` — the user already has a brand; edit it instead.
- `401 UNAUTHENTICATED` — missing or expired bearer token.

## Dashboard behaviour

- The brand lives in **Settings → Brand** at
  `/dashboard/settings?section=brands`. The old `/dashboard/brands` URL
  redirects there.
- With no brand, the section shows a first-run card and opens the create form.
- With a brand, the section edits that single record directly; there is no
  switcher and no “New brand” action.
- The editor has two tabs: **Profile** and **AI memory**.
- Both tabs save through the same `PATCH /api/brands/:brandId` call, update the
  cached brand and refresh the visible form from the server response.
- Deleting asks for confirmation and removes the brand. Posts that still
  reference it prevent deletion until they are removed.
- Empty optional profile fields are sent as `null` overrides, so clearing an
  industry, audience or voice removes it.

## Autopilot behaviour

Selecting **Autopilot** in Brand settings turns on listening, scheduled posting
and supported automatic replies together. Eligible posts and replies do not
wait for per-item approval. Alyph still requires review for sensitive topics,
complaints that need care, sales commitments and uncertain cases. Account
permissions, enabled platform adapters, policy limits and platform API limits
still apply. Automatic reply publishing currently runs through supported X and
Bluesky integrations; other connected platforms do not gain reply capabilities
by selecting Autopilot.

The brand personality guides both posts and replies. The strategy aims for a
mix of useful business content and personality-led interests, community,
lifestyle or humor, instead of making every post a sales pitch. Timely news
commentary must be grounded in recent material Alyph actually observed, with a
source link where available; if there is no suitable source, it should not
invent current events.

## Next steps

- Expose brand intelligence in Settings so the user can inspect and refresh the
  derived voice, beliefs, audience and topic boundaries.
- Let the user edit or veto inferred anti-patterns without editing the raw JSON.
- If multi-business support is ever reintroduced, add a `BrandSocialAccount`
  join table instead of putting `brandId` on `SocialAccount`; one platform
  account may serve more than one business.
