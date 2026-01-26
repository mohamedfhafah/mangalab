-- Add deterministic reference metadata
ALTER TABLE "ProjectReference"
ADD COLUMN "isPrimary" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "confidence" DOUBLE PRECISION;
