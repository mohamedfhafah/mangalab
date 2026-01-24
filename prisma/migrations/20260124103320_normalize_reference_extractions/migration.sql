-- CreateTable
CREATE TABLE "ProjectReferenceCharacter" (
    "id" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "hairColor" TEXT NOT NULL,
    "eyeColor" TEXT NOT NULL,
    "skinTone" TEXT NOT NULL,
    "outfits" JSONB NOT NULL,
    "features" TEXT,
    "referenceImageUrl" TEXT,
    "sources" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectReferenceCharacter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectReferenceCharacter_referenceId_idx" ON "ProjectReferenceCharacter"("referenceId");

-- AddForeignKey
ALTER TABLE "ProjectReferenceCharacter" ADD CONSTRAINT "ProjectReferenceCharacter_referenceId_fkey" FOREIGN KEY ("referenceId") REFERENCES "ProjectReference"("id") ON DELETE CASCADE ON UPDATE CASCADE;
