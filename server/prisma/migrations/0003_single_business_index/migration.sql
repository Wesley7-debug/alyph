-- `Business.ownerId` is now unique, so the old non-unique owner id index is
-- redundant. Keep only the unique index that enforces one business per user.
DROP INDEX IF EXISTS "Business_ownerId_idx";
