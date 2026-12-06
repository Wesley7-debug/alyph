-- Fold brand memory into Brand so the model has two tables: User and Brand.
-- Existing memory rows are copied before the side table is dropped.

ALTER TABLE "Brand"
  ADD COLUMN "summary" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "pillars" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "values" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "Brand" AS brand
SET
  "summary" = memory."summary",
  "pillars" = memory."pillars",
  "values" = memory."values"
FROM "BrandMemory" AS memory
WHERE memory."brandId" = brand."id";

DROP TABLE "BrandMemory";
