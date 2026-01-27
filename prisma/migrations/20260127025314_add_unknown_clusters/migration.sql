-- CreateEnum
CREATE TYPE "UnknownClusterStatus" AS ENUM ('ACTIVE', 'PROMOTED', 'MERGED');

-- AlterTable
ALTER TABLE "CharacterAppearance" ADD COLUMN     "unknownClusterId" TEXT;

-- CreateTable
CREATE TABLE "UnknownCluster" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "label" TEXT,
    "status" "UnknownClusterStatus" NOT NULL DEFAULT 'ACTIVE',
    "embeddingId" TEXT,
    "appearanceCount" INTEGER NOT NULL DEFAULT 0,
    "promotedCharacterId" TEXT,
    "mergedIntoId" TEXT,
    "sampleAppearanceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnknownCluster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UnknownCluster_sampleAppearanceId_key" ON "UnknownCluster"("sampleAppearanceId");

-- CreateIndex
CREATE INDEX "UnknownCluster_seriesId_idx" ON "UnknownCluster"("seriesId");

-- CreateIndex
CREATE INDEX "UnknownCluster_status_idx" ON "UnknownCluster"("status");

-- CreateIndex
CREATE INDEX "UnknownCluster_embeddingId_idx" ON "UnknownCluster"("embeddingId");

-- CreateIndex
CREATE INDEX "UnknownCluster_promotedCharacterId_idx" ON "UnknownCluster"("promotedCharacterId");

-- CreateIndex
CREATE INDEX "UnknownCluster_mergedIntoId_idx" ON "UnknownCluster"("mergedIntoId");

-- CreateIndex
CREATE INDEX "UnknownCluster_sampleAppearanceId_idx" ON "UnknownCluster"("sampleAppearanceId");

-- CreateIndex
CREATE INDEX "CharacterAppearance_unknownClusterId_idx" ON "CharacterAppearance"("unknownClusterId");

-- AddForeignKey
ALTER TABLE "CharacterAppearance" ADD CONSTRAINT "CharacterAppearance_unknownClusterId_fkey" FOREIGN KEY ("unknownClusterId") REFERENCES "UnknownCluster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnknownCluster" ADD CONSTRAINT "UnknownCluster_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnknownCluster" ADD CONSTRAINT "UnknownCluster_embeddingId_fkey" FOREIGN KEY ("embeddingId") REFERENCES "Embedding"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnknownCluster" ADD CONSTRAINT "UnknownCluster_promotedCharacterId_fkey" FOREIGN KEY ("promotedCharacterId") REFERENCES "SeriesCharacter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnknownCluster" ADD CONSTRAINT "UnknownCluster_mergedIntoId_fkey" FOREIGN KEY ("mergedIntoId") REFERENCES "UnknownCluster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnknownCluster" ADD CONSTRAINT "UnknownCluster_sampleAppearanceId_fkey" FOREIGN KEY ("sampleAppearanceId") REFERENCES "CharacterAppearance"("id") ON DELETE SET NULL ON UPDATE CASCADE;
