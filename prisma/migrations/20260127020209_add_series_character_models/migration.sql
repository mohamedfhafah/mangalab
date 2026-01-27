-- CreateTable
CREATE TABLE "SeriesCharacter" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "features" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeriesCharacter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CharacterVariant" (
    "id" TEXT NOT NULL,
    "seriesCharacterId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CharacterVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CharacterPalette" (
    "id" TEXT NOT NULL,
    "seriesCharacterId" TEXT,
    "variantId" TEXT,
    "label" TEXT,
    "hairColor" TEXT NOT NULL,
    "eyeColor" TEXT NOT NULL,
    "skinTone" TEXT NOT NULL,
    "outfits" JSONB NOT NULL,
    "confidence" DOUBLE PRECISION,
    "source" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CharacterPalette_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceAsset" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "seriesCharacterId" TEXT,
    "variantId" TEXT,
    "imageUrl" TEXT NOT NULL,
    "label" TEXT,
    "confidence" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferenceAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeriesCharacter_seriesId_idx" ON "SeriesCharacter"("seriesId");

-- CreateIndex
CREATE UNIQUE INDEX "SeriesCharacter_seriesId_name_key" ON "SeriesCharacter"("seriesId", "name");

-- CreateIndex
CREATE INDEX "CharacterVariant_seriesCharacterId_idx" ON "CharacterVariant"("seriesCharacterId");

-- CreateIndex
CREATE UNIQUE INDEX "CharacterVariant_seriesCharacterId_name_key" ON "CharacterVariant"("seriesCharacterId", "name");

-- CreateIndex
CREATE INDEX "CharacterPalette_seriesCharacterId_idx" ON "CharacterPalette"("seriesCharacterId");

-- CreateIndex
CREATE INDEX "CharacterPalette_variantId_idx" ON "CharacterPalette"("variantId");

-- CreateIndex
CREATE INDEX "ReferenceAsset_seriesId_idx" ON "ReferenceAsset"("seriesId");

-- CreateIndex
CREATE INDEX "ReferenceAsset_seriesCharacterId_idx" ON "ReferenceAsset"("seriesCharacterId");

-- CreateIndex
CREATE INDEX "ReferenceAsset_variantId_idx" ON "ReferenceAsset"("variantId");

-- AddForeignKey
ALTER TABLE "SeriesCharacter" ADD CONSTRAINT "SeriesCharacter_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterVariant" ADD CONSTRAINT "CharacterVariant_seriesCharacterId_fkey" FOREIGN KEY ("seriesCharacterId") REFERENCES "SeriesCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterPalette" ADD CONSTRAINT "CharacterPalette_seriesCharacterId_fkey" FOREIGN KEY ("seriesCharacterId") REFERENCES "SeriesCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterPalette" ADD CONSTRAINT "CharacterPalette_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "CharacterVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceAsset" ADD CONSTRAINT "ReferenceAsset_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceAsset" ADD CONSTRAINT "ReferenceAsset_seriesCharacterId_fkey" FOREIGN KEY ("seriesCharacterId") REFERENCES "SeriesCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceAsset" ADD CONSTRAINT "ReferenceAsset_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "CharacterVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
