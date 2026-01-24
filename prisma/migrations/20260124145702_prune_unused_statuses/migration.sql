-- Normalize unused enum values before pruning
UPDATE "Project" SET "status" = 'PROCESSING' WHERE "status" = 'ANALYZING';
UPDATE "Project" SET "status" = 'COMPLETED' WHERE "status" = 'READY';
UPDATE "Page" SET "status" = 'PENDING' WHERE "status" = 'ANALYZED';

-- ProjectStatus enum cleanup
ALTER TYPE "ProjectStatus" RENAME TO "ProjectStatus_old";
CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'PROCESSING', 'COMPLETED', 'FAILED');
ALTER TABLE "Project" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Project" ALTER COLUMN "status" TYPE "ProjectStatus" USING "status"::text::"ProjectStatus";
ALTER TABLE "Project" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
DROP TYPE "ProjectStatus_old";

-- PageStatus enum cleanup
ALTER TYPE "PageStatus" RENAME TO "PageStatus_old";
CREATE TYPE "PageStatus" AS ENUM ('PENDING', 'ANALYZING', 'PROCESSING', 'COMPLETED', 'SKIPPED', 'FAILED');
ALTER TABLE "Page" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Page" ALTER COLUMN "status" TYPE "PageStatus" USING "status"::text::"PageStatus";
ALTER TABLE "Page" ALTER COLUMN "status" SET DEFAULT 'PENDING';
DROP TYPE "PageStatus_old";
