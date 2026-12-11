-- Persistent character memory and initiative decisions.
-- This migration is intentionally additive: it does not touch the existing
-- agent, listening, engagement or intelligence tables.

CREATE TABLE "CharacterMemory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "evidenceCount" INTEGER NOT NULL DEFAULT 1,
    "source" TEXT NOT NULL DEFAULT 'character_engine',
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CharacterMemory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CharacterDecision" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "behaviorType" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT,
    "platform" TEXT,
    "title" TEXT NOT NULL DEFAULT '',
    "topic" TEXT NOT NULL DEFAULT '',
    "angle" TEXT NOT NULL DEFAULT '',
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "relevance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "novelty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "timeliness" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "continuity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "risk" TEXT NOT NULL DEFAULT 'low',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "rationale" TEXT NOT NULL DEFAULT '',
    "payload" JSONB,
    "fingerprint" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CharacterDecision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CharacterMemory_brandId_kind_key_key"
    ON "CharacterMemory"("brandId", "kind", "key");
CREATE INDEX "CharacterMemory_brandId_kind_lastSeenAt_idx"
    ON "CharacterMemory"("brandId", "kind", "lastSeenAt");
CREATE INDEX "CharacterMemory_brandId_expiresAt_idx"
    ON "CharacterMemory"("brandId", "expiresAt");

CREATE UNIQUE INDEX "CharacterDecision_brandId_fingerprint_key"
    ON "CharacterDecision"("brandId", "fingerprint");
CREATE INDEX "CharacterDecision_brandId_createdAt_idx"
    ON "CharacterDecision"("brandId", "createdAt");
CREATE INDEX "CharacterDecision_brandId_behaviorType_createdAt_idx"
    ON "CharacterDecision"("brandId", "behaviorType", "createdAt");
CREATE INDEX "CharacterDecision_brandId_decision_createdAt_idx"
    ON "CharacterDecision"("brandId", "decision", "createdAt");

ALTER TABLE "CharacterMemory"
    ADD CONSTRAINT "CharacterMemory_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CharacterMemory"
    ADD CONSTRAINT "CharacterMemory_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CharacterDecision"
    ADD CONSTRAINT "CharacterDecision_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CharacterDecision"
    ADD CONSTRAINT "CharacterDecision_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
