-- Account settings: profile preferences stored on the single Alyph account.
-- Additive only. Existing rows receive the defaults.

ALTER TABLE "User"
    ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC',
    ADD COLUMN "weekStartsOn" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "defaultAutonomyMode" TEXT NOT NULL DEFAULT 'approve',
    ADD COLUMN "publishingWindowStart" TEXT NOT NULL DEFAULT '09:00',
    ADD COLUMN "publishingWindowEnd" TEXT NOT NULL DEFAULT '17:00',
    ADD COLUMN "notifyApprovals" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "notifyFailures" BOOLEAN NOT NULL DEFAULT true;
