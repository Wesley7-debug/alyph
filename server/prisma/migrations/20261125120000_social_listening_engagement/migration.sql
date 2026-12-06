-- Social listening and engagement intelligence.
-- Additive migration: it preserves existing brands, inbox items and posts.

-- ---------------------------------------------------------------------------
-- Monitored keywords
-- ---------------------------------------------------------------------------
CREATE TABLE "ListeningKeyword" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "normalizedValue" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'brand',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "platforms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListeningKeyword_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ListeningKeyword_brandId_normalizedValue_key"
    ON "ListeningKeyword"("brandId", "normalizedValue");
CREATE INDEX "ListeningKeyword_userId_isActive_idx"
    ON "ListeningKeyword"("userId", "isActive");
CREATE INDEX "ListeningKeyword_brandId_isActive_idx"
    ON "ListeningKeyword"("brandId", "isActive");
CREATE INDEX "ListeningKeyword_brandId_kind_idx"
    ON "ListeningKeyword"("brandId", "kind");

-- ---------------------------------------------------------------------------
-- Historical normalized mentions
-- ---------------------------------------------------------------------------
CREATE TABLE "ListeningMention" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "keywordId" TEXT,
    "matchedKeyword" TEXT NOT NULL,
    "matchedKeywordKind" TEXT NOT NULL DEFAULT 'brand',
    "platform" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "authorHandle" TEXT,
    "authorAvatarUrl" TEXT,
    "text" TEXT NOT NULL,
    "url" TEXT,
    "postedAt" TIMESTAMP(3) NOT NULL,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "replyCount" INTEGER NOT NULL DEFAULT 0,
    "repostCount" INTEGER NOT NULL DEFAULT 0,
    "quoteCount" INTEGER NOT NULL DEFAULT 0,
    "shareCount" INTEGER NOT NULL DEFAULT 0,
    "language" TEXT,
    "metadata" JSONB,
    "listeningStatus" TEXT NOT NULL DEFAULT 'NEW',
    "analysisStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "analysisError" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListeningMention_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ListeningMention_userId_platform_externalId_key"
    ON "ListeningMention"("userId", "platform", "externalId");
CREATE INDEX "ListeningMention_brandId_postedAt_idx"
    ON "ListeningMention"("brandId", "postedAt");
CREATE INDEX "ListeningMention_brandId_listeningStatus_idx"
    ON "ListeningMention"("brandId", "listeningStatus");
CREATE INDEX "ListeningMention_brandId_analysisStatus_idx"
    ON "ListeningMention"("brandId", "analysisStatus");
CREATE INDEX "ListeningMention_brandId_matchedKeyword_idx"
    ON "ListeningMention"("brandId", "matchedKeyword");
CREATE INDEX "ListeningMention_userId_platform_postedAt_idx"
    ON "ListeningMention"("userId", "platform", "postedAt");

-- ---------------------------------------------------------------------------
-- Structured analysis
-- ---------------------------------------------------------------------------
CREATE TABLE "MentionAnalysis" (
    "id" TEXT NOT NULL,
    "mentionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "sentiment" TEXT NOT NULL DEFAULT 'neutral',
    "sentimentScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "intent" TEXT NOT NULL DEFAULT 'general_discussion',
    "relevance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "urgency" TEXT NOT NULL DEFAULT 'low',
    "importance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "opportunityScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hasOpportunity" BOOLEAN NOT NULL DEFAULT false,
    "opportunitySummary" TEXT,
    "requiresHuman" BOOLEAN NOT NULL DEFAULT false,
    "sensitive" BOOLEAN NOT NULL DEFAULT false,
    "topics" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "reasoning" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'heuristic',
    "provider" TEXT,
    "model" TEXT,
    "analysisVersion" INTEGER NOT NULL DEFAULT 1,
    "validated" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MentionAnalysis_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MentionAnalysis_mentionId_key"
    ON "MentionAnalysis"("mentionId");
CREATE INDEX "MentionAnalysis_brandId_intent_idx"
    ON "MentionAnalysis"("brandId", "intent");
CREATE INDEX "MentionAnalysis_brandId_urgency_idx"
    ON "MentionAnalysis"("brandId", "urgency");
CREATE INDEX "MentionAnalysis_brandId_sentiment_idx"
    ON "MentionAnalysis"("brandId", "sentiment");
CREATE INDEX "MentionAnalysis_brandId_requiresHuman_idx"
    ON "MentionAnalysis"("brandId", "requiresHuman");

-- ---------------------------------------------------------------------------
-- Recommendations and autonomy policy
-- ---------------------------------------------------------------------------
CREATE TABLE "EngagementRecommendation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "mentionId" TEXT NOT NULL,
    "action" TEXT NOT NULL DEFAULT 'monitor',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "rationale" TEXT NOT NULL DEFAULT '',
    "suggestedReply" TEXT,
    "suggestedTone" TEXT,
    "autonomyDecision" TEXT NOT NULL DEFAULT 'suggest',
    "requiresHuman" BOOLEAN NOT NULL DEFAULT true,
    "policyReason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "source" TEXT NOT NULL DEFAULT 'ai',
    "provider" TEXT,
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngagementRecommendation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EngagementRecommendation_mentionId_key"
    ON "EngagementRecommendation"("mentionId");
CREATE INDEX "EngagementRecommendation_brandId_status_idx"
    ON "EngagementRecommendation"("brandId", "status");
CREATE INDEX "EngagementRecommendation_brandId_priority_idx"
    ON "EngagementRecommendation"("brandId", "priority");
CREATE INDEX "EngagementRecommendation_brandId_autonomyDecision_idx"
    ON "EngagementRecommendation"("brandId", "autonomyDecision");

CREATE TABLE "EngagementPolicy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "listeningEnabled" BOOLEAN NOT NULL DEFAULT false,
    "autopilotReplies" BOOLEAN NOT NULL DEFAULT true,
    "autoPublishEnabled" BOOLEAN NOT NULL DEFAULT false,
    "autoPublishPlatforms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "autoPublishIntents" TEXT[] NOT NULL DEFAULT ARRAY['praise']::TEXT[],
    "minRelevance" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    "minOpportunityScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dailyAutoReplyLimit" INTEGER NOT NULL DEFAULT 3,
    "requireApprovalForComplaints" BOOLEAN NOT NULL DEFAULT true,
    "requireApprovalForSensitive" BOOLEAN NOT NULL DEFAULT true,
    "requireApprovalForSales" BOOLEAN NOT NULL DEFAULT true,
    "lastListeningSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngagementPolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EngagementPolicy_userId_key"
    ON "EngagementPolicy"("userId");
CREATE UNIQUE INDEX "EngagementPolicy_brandId_key"
    ON "EngagementPolicy"("brandId");

-- ---------------------------------------------------------------------------
-- Reply versions and immutable audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE "EngagementReply" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "engagementItemId" TEXT NOT NULL,
    "mentionId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "text" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'ai',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvalState" TEXT NOT NULL DEFAULT 'PENDING',
    "provider" TEXT,
    "model" TEXT,
    "externalReplyId" TEXT,
    "externalUrl" TEXT,
    "publishError" TEXT,
    "approvedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngagementReply_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EngagementReply_engagementItemId_version_key"
    ON "EngagementReply"("engagementItemId", "version");
CREATE INDEX "EngagementReply_brandId_status_idx"
    ON "EngagementReply"("brandId", "status");
CREATE INDEX "EngagementReply_mentionId_idx"
    ON "EngagementReply"("mentionId");

CREATE TABLE "EngagementAuditEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "engagementItemId" TEXT,
    "mentionId" TEXT,
    "recommendationId" TEXT,
    "actorType" TEXT NOT NULL DEFAULT 'system',
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EngagementAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EngagementAuditEvent_brandId_createdAt_idx"
    ON "EngagementAuditEvent"("brandId", "createdAt");
CREATE INDEX "EngagementAuditEvent_engagementItemId_createdAt_idx"
    ON "EngagementAuditEvent"("engagementItemId", "createdAt");
CREATE INDEX "EngagementAuditEvent_mentionId_createdAt_idx"
    ON "EngagementAuditEvent"("mentionId", "createdAt");
CREATE INDEX "EngagementAuditEvent_action_idx"
    ON "EngagementAuditEvent"("action");

CREATE TABLE "ListeningSyncRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "keywordCount" INTEGER NOT NULL DEFAULT 0,
    "platforms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "mentionsFound" INTEGER NOT NULL DEFAULT 0,
    "mentionsCreated" INTEGER NOT NULL DEFAULT 0,
    "mentionsUpdated" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningSyncRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ListeningSyncRun_brandId_startedAt_idx"
    ON "ListeningSyncRun"("brandId", "startedAt");
CREATE INDEX "ListeningSyncRun_userId_startedAt_idx"
    ON "ListeningSyncRun"("userId", "startedAt");

-- ---------------------------------------------------------------------------
-- Extend the existing inbox row with listening metadata
-- ---------------------------------------------------------------------------
ALTER TABLE "EngagementItem"
    ADD COLUMN IF NOT EXISTS "mentionId" TEXT,
    ADD COLUMN IF NOT EXISTS "recommendationId" TEXT,
    ADD COLUMN IF NOT EXISTS "intent" TEXT NOT NULL DEFAULT 'general_discussion',
    ADD COLUMN IF NOT EXISTS "urgency" TEXT NOT NULL DEFAULT 'low',
    ADD COLUMN IF NOT EXISTS "priority" TEXT NOT NULL DEFAULT 'medium',
    ADD COLUMN IF NOT EXISTS "relevance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "requiresHuman" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS "policyDecision" TEXT,
    ADD COLUMN IF NOT EXISTS "analysisSummary" TEXT,
    ADD COLUMN IF NOT EXISTS "autoPublishEligible" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "EngagementItem_mentionId_key"
    ON "EngagementItem"("mentionId");
CREATE UNIQUE INDEX IF NOT EXISTS "EngagementItem_recommendationId_key"
    ON "EngagementItem"("recommendationId");
CREATE INDEX IF NOT EXISTS "EngagementItem_brandId_priority_idx"
    ON "EngagementItem"("brandId", "priority");
CREATE INDEX IF NOT EXISTS "EngagementItem_brandId_urgency_idx"
    ON "EngagementItem"("brandId", "urgency");
CREATE INDEX IF NOT EXISTS "EngagementItem_brandId_intent_idx"
    ON "EngagementItem"("brandId", "intent");
CREATE INDEX IF NOT EXISTS "EngagementItem_brandId_requiresHuman_idx"
    ON "EngagementItem"("brandId", "requiresHuman");

-- ---------------------------------------------------------------------------
-- Foreign keys
-- ---------------------------------------------------------------------------
ALTER TABLE "ListeningKeyword"
    ADD CONSTRAINT "ListeningKeyword_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListeningKeyword"
    ADD CONSTRAINT "ListeningKeyword_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ListeningMention"
    ADD CONSTRAINT "ListeningMention_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListeningMention"
    ADD CONSTRAINT "ListeningMention_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListeningMention"
    ADD CONSTRAINT "ListeningMention_keywordId_fkey"
    FOREIGN KEY ("keywordId") REFERENCES "ListeningKeyword"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MentionAnalysis"
    ADD CONSTRAINT "MentionAnalysis_mentionId_fkey"
    FOREIGN KEY ("mentionId") REFERENCES "ListeningMention"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MentionAnalysis"
    ADD CONSTRAINT "MentionAnalysis_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MentionAnalysis"
    ADD CONSTRAINT "MentionAnalysis_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EngagementRecommendation"
    ADD CONSTRAINT "EngagementRecommendation_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementRecommendation"
    ADD CONSTRAINT "EngagementRecommendation_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementRecommendation"
    ADD CONSTRAINT "EngagementRecommendation_mentionId_fkey"
    FOREIGN KEY ("mentionId") REFERENCES "ListeningMention"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EngagementPolicy"
    ADD CONSTRAINT "EngagementPolicy_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementPolicy"
    ADD CONSTRAINT "EngagementPolicy_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EngagementReply"
    ADD CONSTRAINT "EngagementReply_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementReply"
    ADD CONSTRAINT "EngagementReply_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementReply"
    ADD CONSTRAINT "EngagementReply_engagementItemId_fkey"
    FOREIGN KEY ("engagementItemId") REFERENCES "EngagementItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementReply"
    ADD CONSTRAINT "EngagementReply_mentionId_fkey"
    FOREIGN KEY ("mentionId") REFERENCES "ListeningMention"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EngagementAuditEvent"
    ADD CONSTRAINT "EngagementAuditEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementAuditEvent"
    ADD CONSTRAINT "EngagementAuditEvent_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngagementAuditEvent"
    ADD CONSTRAINT "EngagementAuditEvent_engagementItemId_fkey"
    FOREIGN KEY ("engagementItemId") REFERENCES "EngagementItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ListeningSyncRun"
    ADD CONSTRAINT "ListeningSyncRun_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListeningSyncRun"
    ADD CONSTRAINT "ListeningSyncRun_brandId_fkey"
    FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EngagementItem"
    ADD CONSTRAINT "EngagementItem_mentionId_fkey"
    FOREIGN KEY ("mentionId") REFERENCES "ListeningMention"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EngagementItem"
    ADD CONSTRAINT "EngagementItem_recommendationId_fkey"
    FOREIGN KEY ("recommendationId") REFERENCES "EngagementRecommendation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Backfill legacy listening keywords from Brand.listeningKeywords
-- ---------------------------------------------------------------------------
INSERT INTO "ListeningKeyword" (
    "id", "userId", "brandId", "value", "normalizedValue", "kind",
    "isActive", "platforms", "createdAt", "updatedAt"
)
SELECT
    'kw_' || replace(gen_random_uuid()::text, '-', ''),
    b."userId",
    b."id",
    btrim(k),
    lower(regexp_replace(btrim(k), '\s+', ' ', 'g')),
    CASE WHEN left(btrim(k), 1) = '#' THEN 'hashtag' ELSE 'brand' END,
    true,
    ARRAY[]::TEXT[],
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Brand" b
CROSS JOIN LATERAL unnest(COALESCE(b."listeningKeywords", ARRAY[]::TEXT[])) AS k
WHERE btrim(k) <> ''
ON CONFLICT ("brandId", "normalizedValue") DO NOTHING;

-- ---------------------------------------------------------------------------
-- Backfill historical mentions from the legacy inbox rows
-- ---------------------------------------------------------------------------
WITH legacy AS (
    SELECT DISTINCT ON (e."userId", e."platform", e."externalId")
        e.*
    FROM "EngagementItem" e
    WHERE e."externalId" IS NOT NULL
    ORDER BY e."userId", e."platform", e."externalId", e."createdAt" ASC
)
INSERT INTO "ListeningMention" (
    "id", "userId", "brandId", "keywordId", "matchedKeyword", "matchedKeywordKind",
    "platform", "externalId", "author", "authorHandle", "authorAvatarUrl",
    "text", "url", "postedAt", "likeCount", "replyCount", "repostCount",
    "quoteCount", "shareCount", "language", "metadata", "listeningStatus",
    "analysisStatus", "analysisError", "firstSeenAt", "lastSeenAt",
    "createdAt", "updatedAt"
)
SELECT
    'lm_' || replace(gen_random_uuid()::text, '-', ''),
    legacy."userId",
    legacy."brandId",
    NULL,
    COALESCE(legacy."matchedKeyword", 'legacy'),
    'brand',
    legacy."platform",
    legacy."externalId",
    legacy."author",
    legacy."authorHandle",
    NULL,
    legacy."message",
    legacy."sourceUrl",
    COALESCE(legacy."sourcePublishedAt", legacy."createdAt"),
    0, 0, 0, 0, 0,
    NULL,
    NULL,
    COALESCE(legacy."listeningStatus", 'NEW'),
    'PENDING',
    NULL,
    COALESCE(legacy."sourcePublishedAt", legacy."createdAt"),
    COALESCE(legacy."sourcePublishedAt", legacy."createdAt"),
    legacy."createdAt",
    CURRENT_TIMESTAMP
FROM legacy
ON CONFLICT ("userId", "platform", "externalId") DO NOTHING;

UPDATE "EngagementItem" e
SET "mentionId" = m."id"
FROM "ListeningMention" m
WHERE e."mentionId" IS NULL
  AND m."userId" = e."userId"
  AND m."platform" = e."platform"
  AND m."externalId" = e."externalId";

-- ---------------------------------------------------------------------------
-- Default policy per brand: listening is opt-in, so it starts off.
-- ---------------------------------------------------------------------------
INSERT INTO "EngagementPolicy" (
    "id", "userId", "brandId", "listeningEnabled", "autopilotReplies",
    "autoPublishEnabled", "autoPublishPlatforms", "autoPublishIntents",
    "minRelevance", "minOpportunityScore", "dailyAutoReplyLimit",
    "requireApprovalForComplaints", "requireApprovalForSensitive",
    "requireApprovalForSales", "createdAt", "updatedAt"
)
SELECT
    'ep_' || replace(gen_random_uuid()::text, '-', ''),
    b."userId",
    b."id",
    false,
    true,
    false,
    ARRAY[]::TEXT[],
    ARRAY['praise']::TEXT[],
    0.75,
    0,
    3,
    true,
    true,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Brand" b
ON CONFLICT ("brandId") DO NOTHING;
