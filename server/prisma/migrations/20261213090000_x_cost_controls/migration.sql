-- X has its own, slower listening cursor because it is the only platform whose
-- read API is billed. Additive only: existing keywords keep their Bluesky/public
-- cursor and receive a null X cursor, which makes the first paid X pass run once.
ALTER TABLE "ListeningKeyword" ADD COLUMN "lastXSyncedAt" TIMESTAMP(3);
