-- Listening keywords and engagement autonomy live on the existing Brand row,
-- so the two feature areas do not need separate settings tables.
ALTER TABLE "Brand" ADD COLUMN "listeningKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Brand" ADD COLUMN "engagementAutonomy" TEXT NOT NULL DEFAULT 'approve';

-- CreateTable
CREATE TABLE "ListeningMention" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "authorHandle" TEXT,
    "text" TEXT NOT NULL,
    "url" TEXT,
    "sentiment" TEXT NOT NULL DEFAULT 'neutral',
    "matchedKeyword" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListeningMention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngagementItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'mention',
    "author" TEXT NOT NULL,
    "authorHandle" TEXT,
    "message" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "externalId" TEXT,
    "mentionId" TEXT,
    "aiDraft" TEXT,
    "replyText" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "draftedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "ignoredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngagementItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ListeningMention_userId_postedAt_idx" ON "ListeningMention"("userId", "postedAt");

-- CreateIndex
CREATE INDEX "ListeningMention_brandId_sentiment_idx" ON "ListeningMention"("brandId", "sentiment");

-- CreateIndex
CREATE INDEX "ListeningMention_brandId_status_idx" ON "ListeningMention"("brandId", "status");

-- CreateIndex
CREATE INDEX "ListeningMention_brandId_postedAt_idx" ON "ListeningMention"("brandId", "postedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningMention_userId_platform_externalId_key" ON "ListeningMention"("userId", "platform", "externalId");

-- CreateIndex
CREATE INDEX "EngagementItem_userId_status_idx" ON "EngagementItem"("userId", "status");

-- CreateIndex
CREATE INDEX "EngagementItem_brandId_status_idx" ON "EngagementItem"("brandId", "status");

-- CreateIndex
CREATE INDEX "EngagementItem_brandId_kind_idx" ON "EngagementItem"("brandId", "kind");

-- CreateIndex
CREATE INDEX "EngagementItem_brandId_createdAt_idx" ON "EngagementItem"("brandId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EngagementItem_userId_platform_externalId_key" ON "EngagementItem"("userId", "platform", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "EngagementItem_mentionId_key" ON "EngagementItem"("mentionId");

-- AddForeignKey
ALTER TABLE "ListeningMention" ADD CONSTRAINT "ListeningMention_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningMention" ADD CONSTRAINT "ListeningMention_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementItem" ADD CONSTRAINT "EngagementItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementItem" ADD CONSTRAINT "EngagementItem_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementItem" ADD CONSTRAINT "EngagementItem_mentionId_fkey" FOREIGN KEY ("mentionId") REFERENCES "ListeningMention"("id") ON DELETE SET NULL ON UPDATE CASCADE;
