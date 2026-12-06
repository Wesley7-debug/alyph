-- Per-account permissions the user opts into after connecting.
-- Defaults stay off; the server also gates each action on the OAuth scope.
ALTER TABLE "SocialAccount"
  ADD COLUMN "allowPublishing" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allowComments" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allowAnalytics" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "permissionsUpdatedAt" TIMESTAMP(3);
