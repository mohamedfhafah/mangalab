-- AlterTable
ALTER TABLE "CharacterAppearance" ADD COLUMN     "embeddingId" TEXT;

-- AlterTable
ALTER TABLE "Embedding" ADD COLUMN     "entityId" TEXT,
ADD COLUMN     "entityType" TEXT;

-- CreateIndex
CREATE INDEX "CharacterAppearance_embeddingId_idx" ON "CharacterAppearance"("embeddingId");

-- CreateIndex
CREATE INDEX "Embedding_entityType_entityId_idx" ON "Embedding"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "CharacterAppearance" ADD CONSTRAINT "CharacterAppearance_embeddingId_fkey" FOREIGN KEY ("embeddingId") REFERENCES "Embedding"("id") ON DELETE SET NULL ON UPDATE CASCADE;
