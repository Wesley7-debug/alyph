-- One brand per Alyph user. The application already rejected a second brand;
-- this makes the invariant explicit and race-proof at the database level.
DROP INDEX IF EXISTS "Brand_userId_name_key";
DROP INDEX IF EXISTS "Brand_userId_idx";
CREATE UNIQUE INDEX "Brand_userId_key" ON "Brand"("userId");
