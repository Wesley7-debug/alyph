-- AlterTable
ALTER TABLE "Brand" ADD COLUMN     "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "offerings" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ContentAsset" ADD COLUMN     "campaign" TEXT,
ADD COLUMN     "campaignEndsAt" TIMESTAMP(3),
ADD COLUMN     "category" TEXT,
ADD COLUMN     "description" TEXT;

-- CreateTable
CREATE TABLE "MediaUsage" (
    "id" TEXT NOT NULL,
    "contentAssetId" TEXT NOT NULL,
    "postId" TEXT,
    "publicationId" TEXT,
    "platform" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyStrategy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "weekOf" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "summary" TEXT NOT NULL DEFAULT '',
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pillars" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "platforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendedFrequency" INTEGER NOT NULL DEFAULT 0,
    "focus" TEXT,
    "contextSnapshot" JSONB,
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "approvedAt" TIMESTAMP(3),
    "plannedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyStrategy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StrategySlot" (
    "id" TEXT NOT NULL,
    "strategyId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "scheduledTime" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "pillar" TEXT NOT NULL DEFAULT '',
    "objective" TEXT NOT NULL DEFAULT '',
    "topic" TEXT NOT NULL,
    "angle" TEXT NOT NULL DEFAULT '',
    "format" TEXT NOT NULL DEFAULT 'text',
    "caption" TEXT NOT NULL DEFAULT '',
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mediaIntent" TEXT NOT NULL DEFAULT 'none',
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "planningNote" TEXT,
    "postId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StrategySlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StrategySlotMedia" (
    "id" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "contentAssetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StrategySlotMedia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaUsage_contentAssetId_publishedAt_idx" ON "MediaUsage"("contentAssetId", "publishedAt");

-- CreateIndex
CREATE INDEX "MediaUsage_postId_idx" ON "MediaUsage"("postId");

-- CreateIndex
CREATE INDEX "MediaUsage_platform_publishedAt_idx" ON "MediaUsage"("platform", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MediaUsage_publicationId_contentAssetId_key" ON "MediaUsage"("publicationId", "contentAssetId");

-- CreateIndex
CREATE INDEX "WeeklyStrategy_userId_weekOf_idx" ON "WeeklyStrategy"("userId", "weekOf");

-- CreateIndex
CREATE INDEX "WeeklyStrategy_brandId_status_idx" ON "WeeklyStrategy"("brandId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyStrategy_brandId_weekOf_key" ON "WeeklyStrategy"("brandId", "weekOf");

-- CreateIndex
CREATE UNIQUE INDEX "StrategySlot_postId_key" ON "StrategySlot"("postId");

-- CreateIndex
CREATE INDEX "StrategySlot_strategyId_dayOfWeek_idx" ON "StrategySlot"("strategyId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "StrategySlot_status_idx" ON "StrategySlot"("status");

-- CreateIndex
CREATE INDEX "StrategySlotMedia_contentAssetId_idx" ON "StrategySlotMedia"("contentAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "StrategySlotMedia_slotId_contentAssetId_key" ON "StrategySlotMedia"("slotId", "contentAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "StrategySlotMedia_slotId_position_key" ON "StrategySlotMedia"("slotId", "position");

-- CreateIndex
CREATE INDEX "ContentAsset_userId_category_idx" ON "ContentAsset"("userId", "category");

-- CreateIndex
CREATE INDEX "ContentAsset_userId_campaign_idx" ON "ContentAsset"("userId", "campaign");

-- AddForeignKey
ALTER TABLE "MediaUsage" ADD CONSTRAINT "MediaUsage_contentAssetId_fkey" FOREIGN KEY ("contentAssetId") REFERENCES "ContentAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaUsage" ADD CONSTRAINT "MediaUsage_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaUsage" ADD CONSTRAINT "MediaUsage_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "PostPublication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyStrategy" ADD CONSTRAINT "WeeklyStrategy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyStrategy" ADD CONSTRAINT "WeeklyStrategy_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StrategySlot" ADD CONSTRAINT "StrategySlot_strategyId_fkey" FOREIGN KEY ("strategyId") REFERENCES "WeeklyStrategy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StrategySlot" ADD CONSTRAINT "StrategySlot_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StrategySlotMedia" ADD CONSTRAINT "StrategySlotMedia_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "StrategySlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StrategySlotMedia" ADD CONSTRAINT "StrategySlotMedia_contentAssetId_fkey" FOREIGN KEY ("contentAssetId") REFERENCES "ContentAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
