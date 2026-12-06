-- Brand profiles and the AI memory attached to each brand.

CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "industry" TEXT,
    "audience" TEXT,
    "voice" TEXT,
    "autonomyMode" TEXT NOT NULL DEFAULT 'approve',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BrandMemory" (
    "brandId" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "pillars" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "values" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandMemory_pkey" PRIMARY KEY ("brandId")
);

CREATE UNIQUE INDEX "Brand_userId_name_key" ON "Brand"("userId", "name");
CREATE INDEX "Brand_userId_idx" ON "Brand"("userId");

ALTER TABLE "Brand"
  ADD CONSTRAINT "Brand_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BrandMemory"
  ADD CONSTRAINT "BrandMemory_brandId_fkey"
  FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
