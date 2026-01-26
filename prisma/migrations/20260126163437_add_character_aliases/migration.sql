-- Add alias support for character profiles and library entries
ALTER TABLE "CharacterProfile"
ADD COLUMN "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "CharacterLibraryEntry"
ADD COLUMN "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
