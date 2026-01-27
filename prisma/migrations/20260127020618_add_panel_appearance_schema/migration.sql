-- CreateEnum
CREATE TYPE "AppearanceStatus" AS ENUM ('MATCHED', 'UNKNOWN', 'REVIEW');

-- CreateTable
CREATE TABLE "Panel" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "panelIndex" INTEGER NOT NULL,
    "geometry" JSONB NOT NULL,
    "cropUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Panel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CharacterAppearance" (
    "id" TEXT NOT NULL,
    "panelId" TEXT NOT NULL,
    "appearanceIndex" INTEGER NOT NULL,
    "bbox" JSONB NOT NULL,
    "mask" JSONB,
    "cropUrl" TEXT,
    "confidence" DOUBLE PRECISION,
    "status" "AppearanceStatus" NOT NULL DEFAULT 'UNKNOWN',
    "seriesCharacterId" TEXT,
    "variantId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CharacterAppearance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppearanceEvidence" (
    "id" TEXT NOT NULL,
    "appearanceId" TEXT NOT NULL,
    "ocrText" TEXT,
    "cues" JSONB,
    "similarity" JSONB,
    "context" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppearanceEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Panel_pageId_idx" ON "Panel"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "Panel_pageId_panelIndex_key" ON "Panel"("pageId", "panelIndex");

-- CreateIndex
CREATE INDEX "CharacterAppearance_panelId_idx" ON "CharacterAppearance"("panelId");

-- CreateIndex
CREATE INDEX "CharacterAppearance_seriesCharacterId_idx" ON "CharacterAppearance"("seriesCharacterId");

-- CreateIndex
CREATE INDEX "CharacterAppearance_variantId_idx" ON "CharacterAppearance"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "CharacterAppearance_panelId_appearanceIndex_key" ON "CharacterAppearance"("panelId", "appearanceIndex");

-- CreateIndex
CREATE UNIQUE INDEX "AppearanceEvidence_appearanceId_key" ON "AppearanceEvidence"("appearanceId");

-- AddForeignKey
ALTER TABLE "Panel" ADD CONSTRAINT "Panel_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterAppearance" ADD CONSTRAINT "CharacterAppearance_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "Panel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterAppearance" ADD CONSTRAINT "CharacterAppearance_seriesCharacterId_fkey" FOREIGN KEY ("seriesCharacterId") REFERENCES "SeriesCharacter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterAppearance" ADD CONSTRAINT "CharacterAppearance_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "CharacterVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppearanceEvidence" ADD CONSTRAINT "AppearanceEvidence_appearanceId_fkey" FOREIGN KEY ("appearanceId") REFERENCES "CharacterAppearance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
