# Content library

The content library stores reusable images and videos for the signed-in user.
Metadata lives in Postgres; the file bytes live in the private Neon Object
Storage bucket `alyph-bucket`.

## Current status

| Area | Status |
| --- | --- |
| Image + video upload | Implemented (JPEG, PNG, WebP, GIF, MP4, WebM, MOV) |
| Fetch, search and filter | Implemented |
| Preview images and play videos | Implemented (signed read URLs) |
| Edit alt text and tags | Implemented |
| Delete from storage and database | Implemented |
| Video thumbnail generation | Not implemented (video cards use a film tile) |
| Brand ownership and usage history | Not implemented yet |
| Direct browser-to-S3 presigned uploads | Not implemented (uploads proxy through the API) |

## Code map

| Area | Location |
| --- | --- |
| Routes | `server/src/features/content/content.routes.ts` |
| Controllers | `server/src/features/content/content.controller.ts` |
| Service | `server/src/features/content/content.service.ts` |
| Validation | `server/src/features/content/content.validators.ts` |
| Serializer | `server/src/features/content/content.serializer.ts` |
| S3 storage | `server/src/features/content/content-storage.ts` |
| Shared contracts | `shared/src/content.ts` |
| Prisma model | `server/prisma/schema.prisma` (`ContentAsset`) |
| Migration | `server/prisma/migrations/20261119150000_add_content_assets/` |
| Page | `client/src/features/content/ContentLibraryPage.tsx` |
| Card | `client/src/features/content/components/ContentCard.tsx` |
| Preview dialog | `client/src/features/content/components/ContentPreview.tsx` |
| Frontend API | `client/src/features/content/content-api.ts` |
| Queries/mutations | `client/src/features/content/useContentAssets.ts` |

## Storage configuration

- The bucket is `CONTENT_S3_BUCKET`, which defaults to `AVATAR_S3_BUCKET`
  (`alyph-bucket`). Both are private.
- `AWS_REGION`, `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID` and
  `AWS_SECRET_ACCESS_KEY` come from Neon Object Storage. See
  `server/.env.example`.
- Object keys are `content/{userId}/{uuid}.{ext}`.
- Reads are short-lived SigV4 GET URLs (six hours), generated per list request.
  Expired previews show a friendly fallback; refreshing the page re-signs them.
- Uploads are proxied through the API with `express.raw`, capped at 50 MB per
  file. The API checks the MIME type and magic bytes before writing to S3.

## Data model

`ContentAsset`:

- `userId` → `User.id`, cascade on user deletion.
- `kind` — `image` or `video`, derived from the MIME type.
- `bucketKey` — unique S3 object key.
- `contentType` — validated MIME type stored with the object.
- `sizeBytes`, `originalName`.
- `altText` — optional, max 1,000 characters.
- `tags` — Postgres text array, max 20 items and 50 characters each, trimmed and
  de-duplicated case-insensitively.
- `createdAt`, `updatedAt`.

## API routes

All routes require `Authorization: Bearer <Neon Auth JWT>` and are scoped to the
signed-in user.

| Method | Path | Body / query | Success |
| --- | --- | --- | --- |
| `GET` | `/api/content` | `q`, `kind=image\|video`, `limit=1..100` | `200 ContentAsset[]` |
| `POST` | `/api/content?filename=...` | Raw file bytes with the file's `Content-Type` | `201 ContentAsset` |
| `GET` | `/api/content/:assetId` | — | `200 ContentAsset` |
| `PATCH` | `/api/content/:assetId` | `{ altText?, tags? }` | `200 ContentAsset` |
| `DELETE` | `/api/content/:assetId` | — | `204 No Content` |

`ContentAsset` responses include the metadata plus:

- `url` — signed read URL.
- `thumbnailUrl` — the same URL for images, `null` for videos.

Search matches the original filename, alt text, or an exact tag. Results are
newest first, default to 60, and are capped at 100 per request.

Upload errors:

- `400 INVALID_CONTENT` — empty body.
- `413 CONTENT_TOO_LARGE` / `PAYLOAD_TOO_LARGE` — over 50 MB.
- `415 UNSUPPORTED_CONTENT_TYPE` — MIME type not allowed.
- `415 INVALID_CONTENT_SIGNATURE` — magic bytes do not match the MIME type.
- `502 CONTENT_UPLOAD_FAILED` — S3 write failed.

Other errors: `404 CONTENT_NOT_FOUND`, `502 CONTENT_DELETE_FAILED`,
`502 CONTENT_SIGNING_FAILED`, `401 UNAUTHENTICATED`.

## Dashboard behaviour

- `/dashboard/content` opens the library with a drag-and-drop uploader, search,
  and All / Images / Videos filters.
- When the library is empty, the uploader expands into a first-run state with a
  single clear upload action.
- Uploads can be multiple files at once; each file is validated client-side and
  uploaded sequentially with a progress indicator.
- The toolbar shows the visible file count and total size, and keeps previous
  results visible while a new search or filter loads.
- The grid is two columns on mobile and expands to three or four columns on
  larger screens. Images show thumbnails; videos show a film tile with a play
  affordance.
- Clicking a card opens a preview dialog with the full image or a video player,
  an "Open original" link, alt text editing and chip-based tag editing. Save is
  disabled until something changes.
- The dialog deletes the file after an inline confirmation.
- Deleting removes the S3 object first, then the metadata row.

## Next steps

- Generate video posters/thumbnails on upload so video cards have previews.
- Associate assets with a brand once social accounts are attached to brands.
- Track asset usage in posts to support recycling suggestions.
- Move to presigned browser uploads for large videos and add upload progress.
