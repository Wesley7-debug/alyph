-- The intelligence overhaul adds durable brand understanding, evidence-backed
-- research, opportunity discovery, a weekly reasoning report and AI run
-- observability. Existing strategy, post and metric tables are preserved.

-- AlterTable
ALTER TABLE "StrategySlot"
ADD COLUMN     "formatType" TEXT NOT NULL DEFAULT 'observation',
ADD COLUMN     "purpose" TEXT NOT NULL DEFAULT 'awareness',
ADD COLUMN     "rationale" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "evidenceRefs" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "BrandIntelligence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "source" TEXT NOT NULL DEFAULT 'derived',
    "profile" JSONB NOT NULL,
    "antiPatterns" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fingerprint" TEXT NOT NULL,
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "derivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandIntelligence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchFinding" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "angle" TEXT,
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "evidence" JSONB NOT NULL,
    "sourceKinds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "relevance" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "fingerprint" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentOpportunity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "thesis" TEXT NOT NULL,
    "whyNow" TEXT NOT NULL,
    "suggestedAngle" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "formatOptions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "platformFit" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "evidenceFindingIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "fingerprint" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyIntelligenceReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "strategyId" TEXT NOT NULL,
    "weekOf" TIMESTAMP(3) NOT NULL,
    "sections" JSONB NOT NULL,
    "findingIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "opportunityIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "evidenceCount" INTEGER NOT NULL DEFAULT 0,
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyIntelligenceReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiGenerationRun" (
    "id" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "userId" TEXT,
    "brandId" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUCCEEDED',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "durationMs" INTEGER NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiGenerationRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BrandIntelligence_userId_key" ON "BrandIntelligence"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BrandIntelligence_brandId_key" ON "BrandIntelligence"("brandId");

-- CreateIndex
CREATE INDEX "BrandIntelligence_expiresAt_idx" ON "BrandIntelligence"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchFinding_brandId_fingerprint_key" ON "ResearchFinding"("brandId", "fingerprint");

-- CreateIndex
CREATE INDEX "ResearchFinding_brandId_kind_observedAt_idx" ON "ResearchFinding"("brandId", "kind", "observedAt");

-- CreateIndex
CREATE INDEX "ResearchFinding_brandId_expiresAt_idx" ON "ResearchFinding"("brandId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ContentOpportunity_brandId_fingerprint_key" ON "ContentOpportunity"("brandId", "fingerprint");

-- CreateIndex
CREATE INDEX "ContentOpportunity_brandId_status_score_idx" ON "ContentOpportunity"("brandId", "status", "score");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyIntelligenceReport_strategyId_key" ON "WeeklyIntelligenceReport"("strategyId");

-- CreateIndex
CREATE INDEX "WeeklyIntelligenceReport_brandId_weekOf_idx" ON "WeeklyIntelligenceReport"("brandId", "weekOf");

-- CreateIndex
CREATE INDEX "AiGenerationRun_task_createdAt_idx" ON "AiGenerationRun"("task", "createdAt");

-- CreateIndex
CREATE INDEX "AiGenerationRun_brandId_createdAt_idx" ON "AiGenerationRun"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "AiGenerationRun_status_createdAt_idx" ON "AiGenerationRun"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "BrandIntelligence" ADD CONSTRAINT "BrandIntelligence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandIntelligence" ADD CONSTRAINT "BrandIntelligence_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentOpportunity" ADD CONSTRAINT "ContentOpportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentOpportunity" ADD CONSTRAINT "ContentOpportunity_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyIntelligenceReport" ADD CONSTRAINT "WeeklyIntelligenceReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyIntelligenceReport" ADD CONSTRAINT "WeeklyIntelligenceReport_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyIntelligenceReport" ADD CONSTRAINT "WeeklyIntelligenceReport_strategyId_fkey" FOREIGN KEY ("strategyId") REFERENCES "WeeklyStrategy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
