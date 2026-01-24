import { Prisma, PrismaClient } from '@prisma/client';
import { normalizeProfileInput, type RawCharacterInput } from '../../src/lib/characters/character-profile';

const prisma = new PrismaClient();

type ExtractedPayload = { characters?: RawCharacterInput[] };

async function main() {
    console.log('🔄 Migrating ProjectReference.extractedData to ProjectReferenceCharacter...');

    const references = await prisma.projectReference.findMany({
        select: {
            id: true,
            extractedData: true,
        },
    });

    let scanned = 0;
    let migrated = 0;
    let cleared = 0;
    let skipped = 0;

    for (const reference of references) {
        scanned += 1;
        const extracted = reference.extractedData;
        if (!extracted || typeof extracted !== 'object') {
            skipped += 1;
            continue;
        }

        const payload = extracted as ExtractedPayload;
        const rawCharacters = Array.isArray(payload.characters) ? payload.characters : [];
        if (rawCharacters.length === 0) {
            skipped += 1;
            continue;
        }

        const existingCount = await prisma.projectReferenceCharacter.count({
            where: { referenceId: reference.id },
        });

        if (existingCount > 0) {
            await prisma.projectReference.update({
                where: { id: reference.id },
                data: { extractedData: Prisma.DbNull },
            });
            cleared += 1;
            skipped += 1;
            continue;
        }

        const normalized = rawCharacters
            .map(character => normalizeProfileInput(character))
            .filter((character): character is NonNullable<typeof character> => Boolean(character));

        if (normalized.length === 0) {
            skipped += 1;
            continue;
        }

        await prisma.projectReferenceCharacter.createMany({
            data: normalized.map(character => ({
                referenceId: reference.id,
                name: character.name,
                description: character.description ?? null,
                hairColor: character.hairColor,
                eyeColor: character.eyeColor,
                skinTone: character.skinTone,
                outfits: character.outfits as Prisma.InputJsonValue,
                features: character.features ?? null,
                referenceImageUrl: character.referenceImageUrl ?? null,
                ...(character.sources
                    ? { sources: character.sources as Prisma.InputJsonValue }
                    : {}),
            })),
        });

        await prisma.projectReference.update({
            where: { id: reference.id },
            data: { extractedData: Prisma.DbNull },
        });

        migrated += 1;
        cleared += 1;
    }

    console.log('✅ Migration complete.');
    console.log(`   - References scanned: ${scanned}`);
    console.log(`   - References migrated: ${migrated}`);
    console.log(`   - References cleared: ${cleared}`);
    console.log(`   - References skipped: ${skipped}`);
}

main()
    .catch((error) => {
        console.error('❌ Migration failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
