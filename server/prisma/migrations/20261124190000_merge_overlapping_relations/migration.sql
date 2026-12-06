-- Consolidate genuinely overlapping rows while keeping core histories and
-- publication/authentication boundaries normalized.

-- The app's OAuth state and the provider SDK's encrypted PKCE state share the
-- same hashed `state` key. Keep both payloads on one short-lived state row.
ALTER TABLE "OAuthState" ADD COLUMN "encryptedState" TEXT;
UPDATE "OAuthState" AS app_state
SET "encryptedState" = flow_state."encryptedState"
FROM "OAuthFlowState" AS flow_state
WHERE flow_state."keyHash" = app_state."stateHash";
DROP TABLE "OAuthFlowState";

-- Both attachment tables have the same shape. A CHECK keeps each row owned by
-- exactly one of a post or a strategy slot; existing links retain their IDs.
CREATE TABLE "MediaAttachment" (
    "id" TEXT NOT NULL,
    "postId" TEXT,
    "strategySlotId" TEXT,
    "contentAssetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MediaAttachment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MediaAttachment_owner_check" CHECK (
      ("postId" IS NOT NULL AND "strategySlotId" IS NULL) OR
      ("postId" IS NULL AND "strategySlotId" IS NOT NULL)
    ),
    CONSTRAINT "MediaAttachment_postId_fkey" FOREIGN KEY ("postId")
      REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MediaAttachment_strategySlotId_fkey" FOREIGN KEY ("strategySlotId")
      REFERENCES "StrategySlot"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MediaAttachment_contentAssetId_fkey" FOREIGN KEY ("contentAssetId")
      REFERENCES "ContentAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "MediaAttachment" ("id", "postId", "strategySlotId", "contentAssetId", "position", "createdAt")
SELECT "id", "postId", NULL, "contentAssetId", "position", "createdAt"
FROM "PostMedia";

INSERT INTO "MediaAttachment" ("id", "postId", "strategySlotId", "contentAssetId", "position", "createdAt")
SELECT "id", NULL, "slotId", "contentAssetId", "position", "createdAt"
FROM "StrategySlotMedia";

CREATE UNIQUE INDEX "MediaAttachment_postId_contentAssetId_key"
  ON "MediaAttachment"("postId", "contentAssetId");
CREATE UNIQUE INDEX "MediaAttachment_strategySlotId_contentAssetId_key"
  ON "MediaAttachment"("strategySlotId", "contentAssetId");
CREATE UNIQUE INDEX "MediaAttachment_postId_position_key"
  ON "MediaAttachment"("postId", "position");
CREATE UNIQUE INDEX "MediaAttachment_strategySlotId_position_key"
  ON "MediaAttachment"("strategySlotId", "position");
CREATE INDEX "MediaAttachment_postId_idx" ON "MediaAttachment"("postId");
CREATE INDEX "MediaAttachment_strategySlotId_idx" ON "MediaAttachment"("strategySlotId");
CREATE INDEX "MediaAttachment_contentAssetId_idx" ON "MediaAttachment"("contentAssetId");

DROP TABLE "StrategySlotMedia";
DROP TABLE "PostMedia";

-- A discovered mention is already a conversation that can be replied to, so
-- store its listening metadata on EngagementItem instead of duplicating it.
ALTER TABLE "EngagementItem"
  ADD COLUMN "matchedKeyword" TEXT,
  ADD COLUMN "sentiment" TEXT NOT NULL DEFAULT 'neutral',
  ADD COLUMN "listeningStatus" TEXT,
  ADD COLUMN "sourcePublishedAt" TIMESTAMP(3),
  ADD COLUMN "inInbox" BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE "EngagementItem" AS item
SET "kind" = 'mention',
    "matchedKeyword" = mention."matchedKeyword",
    "sentiment" = mention."sentiment",
    "listeningStatus" = mention."status",
    "sourcePublishedAt" = mention."postedAt"
FROM "ListeningMention" AS mention
WHERE item."mentionId" = mention."id";

INSERT INTO "EngagementItem" (
  "id", "userId", "brandId", "platform", "kind", "author", "authorHandle",
  "message", "sourceUrl", "externalId", "matchedKeyword", "sentiment",
  "listeningStatus", "sourcePublishedAt", "inInbox", "status", "createdAt", "updatedAt"
)
SELECT
  'mention_' || mention."id", mention."userId", mention."brandId", mention."platform",
  'mention', mention."author", mention."authorHandle", mention."text", mention."url",
  mention."externalId", mention."matchedKeyword", mention."sentiment", mention."status",
  mention."postedAt", FALSE, 'PENDING', mention."createdAt", mention."updatedAt"
FROM "ListeningMention" AS mention
WHERE NOT EXISTS (
  SELECT 1 FROM "EngagementItem" AS item
  WHERE item."userId" = mention."userId"
    AND item."platform" = mention."platform"
    AND item."externalId" = mention."externalId"
);

ALTER TABLE "EngagementItem" DROP CONSTRAINT "EngagementItem_mentionId_fkey";
DROP INDEX "EngagementItem_mentionId_key";
ALTER TABLE "EngagementItem" DROP COLUMN "mentionId";
CREATE INDEX "EngagementItem_brandId_sentiment_idx" ON "EngagementItem"("brandId", "sentiment");
CREATE INDEX "EngagementItem_brandId_listeningStatus_idx" ON "EngagementItem"("brandId", "listeningStatus");
CREATE INDEX "EngagementItem_userId_sourcePublishedAt_idx" ON "EngagementItem"("userId", "sourcePublishedAt");
DROP TABLE "ListeningMention";
