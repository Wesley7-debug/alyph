-- Preserve the historical media rotation baseline for posts published before
-- MediaUsage was introduced. Drafts and non-published deliveries are excluded.
INSERT INTO "MediaUsage" (
    "id",
    "contentAssetId",
    "postId",
    "publicationId",
    "platform",
    "publishedAt",
    "createdAt"
)
SELECT
    'mu_' || md5(publication."id" || ':' || post_media."contentAssetId"),
    post_media."contentAssetId",
    publication."postId",
    publication."id",
    publication."platform",
    publication."publishedAt",
    CURRENT_TIMESTAMP
FROM "PostPublication" AS publication
JOIN "PostMedia" AS post_media
  ON post_media."postId" = publication."postId"
WHERE publication."status" = 'PUBLISHED'
  AND publication."publishedAt" IS NOT NULL
ON CONFLICT ("publicationId", "contentAssetId") DO NOTHING;
