-- Logical posts, per-platform publications, attached content and publish audit.

CREATE TABLE "Post" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "scheduledFor" TIMESTAMP(3),
    "scheduledTimezone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PostPublication" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "socialAccountId" TEXT,
    "platform" TEXT NOT NULL,
    "accountHandle" TEXT NOT NULL,
    "bodyOverride" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "nextAttemptAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    "lockedBy" TEXT,
    "lastErrorCode" TEXT,
    "lastErrorMessage" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "externalPostId" TEXT,
    "externalUrl" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PostPublication_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PostMedia" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "contentAssetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostMedia_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PublishAttempt" (
    "id" TEXT NOT NULL,
    "publicationId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "providerStatus" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublishAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Post_userId_scheduledFor_idx" ON "Post"("userId", "scheduledFor");
CREATE INDEX "Post_brandId_scheduledFor_idx" ON "Post"("brandId", "scheduledFor");
CREATE INDEX "Post_status_scheduledFor_idx" ON "Post"("status", "scheduledFor");

CREATE UNIQUE INDEX "PostPublication_idempotencyKey_key" ON "PostPublication"("idempotencyKey");
CREATE UNIQUE INDEX "PostPublication_postId_socialAccountId_key" ON "PostPublication"("postId", "socialAccountId");
CREATE INDEX "PostPublication_status_nextAttemptAt_idx" ON "PostPublication"("status", "nextAttemptAt");
CREATE INDEX "PostPublication_platform_status_idx" ON "PostPublication"("platform", "status");
CREATE INDEX "PostPublication_postId_idx" ON "PostPublication"("postId");
CREATE INDEX "PostPublication_socialAccountId_idx" ON "PostPublication"("socialAccountId");

CREATE UNIQUE INDEX "PostMedia_postId_contentAssetId_key" ON "PostMedia"("postId", "contentAssetId");
CREATE UNIQUE INDEX "PostMedia_postId_position_key" ON "PostMedia"("postId", "position");
CREATE INDEX "PostMedia_contentAssetId_idx" ON "PostMedia"("contentAssetId");

CREATE UNIQUE INDEX "PublishAttempt_publicationId_attemptNumber_key" ON "PublishAttempt"("publicationId", "attemptNumber");
CREATE INDEX "PublishAttempt_publicationId_createdAt_idx" ON "PublishAttempt"("publicationId", "createdAt");

ALTER TABLE "Post"
  ADD CONSTRAINT "Post_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Post"
  ADD CONSTRAINT "Post_brandId_fkey"
  FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PostPublication"
  ADD CONSTRAINT "PostPublication_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "Post"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PostPublication"
  ADD CONSTRAINT "PostPublication_socialAccountId_fkey"
  FOREIGN KEY ("socialAccountId") REFERENCES "SocialAccount"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PostMedia"
  ADD CONSTRAINT "PostMedia_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "Post"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PostMedia"
  ADD CONSTRAINT "PostMedia_contentAssetId_fkey"
  FOREIGN KEY ("contentAssetId") REFERENCES "ContentAsset"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PublishAttempt"
  ADD CONSTRAINT "PublishAttempt_publicationId_fkey"
  FOREIGN KEY ("publicationId") REFERENCES "PostPublication"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
