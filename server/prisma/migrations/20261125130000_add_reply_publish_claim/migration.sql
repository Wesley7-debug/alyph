-- Store whether a publication counts against the automatic reply limit and
-- default all newly created engagement policies to approval-first behavior.
ALTER TABLE "EngagementReply"
ADD COLUMN "automatic" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "EngagementPolicy"
ALTER COLUMN "autopilotReplies" SET DEFAULT false;

ALTER TABLE "EngagementItem"
ADD COLUMN "urgencyRank" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "priorityRank" INTEGER NOT NULL DEFAULT 0;

UPDATE "EngagementItem"
SET "urgencyRank" = CASE "urgency"
      WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1
    END,
    "priorityRank" = CASE "priority"
      WHEN 'urgent' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1
    END;

CREATE INDEX "EngagementItem_userId_inInbox_priorityRank_urgencyRank_createdAt_idx"
ON "EngagementItem"("userId", "inInbox", "priorityRank", "urgencyRank", "createdAt");

-- The previous opt-in code silently enabled all intents and disabled complaint
-- and sales approval. Restore those safety defaults for policies created by
-- that code while retaining the user's explicit listening/auto-reply choices.
UPDATE "EngagementPolicy"
SET "autoPublishIntents" = ARRAY['praise']::TEXT[],
    "requireApprovalForComplaints" = true,
    "requireApprovalForSales" = true
WHERE "autoPublishIntents" = ARRAY[
        'complaint', 'question', 'recommendation', 'praise',
        'purchase_interest', 'general_discussion'
      ]::TEXT[]
  AND "requireApprovalForComplaints" = false
  AND "requireApprovalForSales" = false;
