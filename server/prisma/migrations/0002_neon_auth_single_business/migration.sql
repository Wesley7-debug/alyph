-- Link each local Alyph user to the Neon Managed Better Auth identity.
ALTER TABLE "User" ADD COLUMN "neonAuthId" TEXT;
CREATE UNIQUE INDEX "User_neonAuthId_key" ON "User"("neonAuthId");

-- The owner's WhatsApp identity now belongs to the business itself.
ALTER TABLE "Business" ADD COLUMN "ownerPhoneE164" TEXT;
ALTER TABLE "Business" ADD COLUMN "ownerWhatsappWaId" TEXT;
ALTER TABLE "Business" ADD COLUMN "ownerVerificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED';
ALTER TABLE "Business" ADD COLUMN "ownerVerificationCodeHash" TEXT;
ALTER TABLE "Business" ADD COLUMN "ownerVerificationExpiresAt" TIMESTAMP(3);
ALTER TABLE "Business" ADD COLUMN "ownerVerifiedAt" TIMESTAMP(3);

-- Preserve existing verified owner data before the member table is removed.
UPDATE "Business" AS b
SET
  "ownerPhoneE164" = m."phoneE164",
  "ownerWhatsappWaId" = m."whatsappWaId",
  "ownerVerificationStatus" = m."verificationStatus",
  "ownerVerificationCodeHash" = m."verificationCodeHash",
  "ownerVerificationExpiresAt" = m."verificationExpiresAt",
  "ownerVerifiedAt" = m."verifiedAt"
FROM (
  SELECT DISTINCT ON ("businessId")
    "businessId",
    "phoneE164",
    "whatsappWaId",
    "verificationStatus",
    "verificationCodeHash",
    "verificationExpiresAt",
    "verifiedAt"
  FROM "BusinessMember"
  WHERE "role" = 'OWNER'
  ORDER BY "businessId", "createdAt" ASC
) AS m
WHERE m."businessId" = b."id";

CREATE UNIQUE INDEX "Business_ownerPhoneE164_key" ON "Business"("ownerPhoneE164");
CREATE UNIQUE INDEX "Business_ownerWhatsappWaId_key" ON "Business"("ownerWhatsappWaId");

-- One business per user.
CREATE UNIQUE INDEX "Business_ownerId_key" ON "Business"("ownerId");

-- Remove the member/operator relation from WhatsApp messages.
ALTER TABLE "WhatsAppMessage" DROP CONSTRAINT IF EXISTS "WhatsAppMessage_memberId_fkey";
ALTER TABLE "WhatsAppMessage" DROP COLUMN IF EXISTS "memberId";

-- These concepts are replaced by the single-business + Neon Auth model.
DROP TABLE IF EXISTS "WhatsAppSession";
DROP TABLE IF EXISTS "BusinessMember";
DROP TABLE IF EXISTS "MagicLink";

-- Google identity is now owned by Neon Auth; the local user no longer stores it.
DROP INDEX IF EXISTS "User_googleId_key";
ALTER TABLE "User" DROP COLUMN IF EXISTS "googleId";
