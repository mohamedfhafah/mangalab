-- Align updatedAt default with Prisma @updatedAt
ALTER TABLE "ProcessedStripeEvent" ALTER COLUMN "updatedAt" DROP DEFAULT;
