-- Reusable image and video assets. Bytes live in Neon Object Storage; this
-- table stores ownership, the bucket key and searchable metadata.

CREATE TABLE "ContentAsset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bucketKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "originalName" TEXT NOT NULL,
    "altText" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentAsset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContentAsset_bucketKey_key" ON "ContentAsset"("bucketKey");
CREATE INDEX "ContentAsset_userId_createdAt_idx" ON "ContentAsset"("userId", "createdAt");
CREATE INDEX "ContentAsset_userId_kind_idx" ON "ContentAsset"("userId", "kind");

ALTER TABLE "ContentAsset"
  ADD CONSTRAINT "ContentAsset_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
