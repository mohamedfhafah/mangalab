import { PrismaClient } from '@prisma/client';
import { getFileAsBase64 } from '@/lib/storage';
import { extractColorEmbeddingFromBase64, DEFAULT_EMBEDDING_MODEL_V2 } from '@/lib/characters/embedding-extraction';
import { storeEmbedding } from '@/lib/characters/embedding-store';

const prisma = new PrismaClient();
const dryRun = process.argv.includes('--dry-run');

async function main() {
    console.log(`🔄 Backfilling series-character embeddings (${DEFAULT_EMBEDDING_MODEL_V2})${dryRun ? ' (dry-run)' : ''}...`);

    const characters = await prisma.seriesCharacter.findMany({
        select: {
            id: true,
            name: true,
            seriesId: true,
        },
    });

    let created = 0;
    let skipped = 0;
    let missing = 0;

    for (const character of characters) {
        const existing = await prisma.embedding.findFirst({
            where: {
                entityType: 'series-character',
                entityId: character.id,
                model: DEFAULT_EMBEDDING_MODEL_V2,
            },
            select: { id: true },
        });

        if (existing) {
            skipped += 1;
            continue;
        }

        const reference = await prisma.referenceAsset.findFirst({
            where: { seriesCharacterId: character.id },
            orderBy: [
                { confidence: 'desc' },
                { createdAt: 'desc' },
            ],
            select: {
                id: true,
                imageUrl: true,
            },
        });

        let sourceUrl: string | null = reference?.imageUrl ?? null;
        let sourceType: 'reference' | 'appearance' | null = reference ? 'reference' : null;
        let sourceId: string | null = reference?.id ?? null;

        if (!sourceUrl) {
            const appearance = await prisma.characterAppearance.findFirst({
                where: {
                    seriesCharacterId: character.id,
                    status: 'MATCHED',
                    OR: [
                        { cropUrl: { not: null } },
                        { panel: { cropUrl: { not: null } } },
                    ],
                },
                orderBy: [
                    { confidence: 'desc' },
                    { createdAt: 'desc' },
                ],
                select: {
                    id: true,
                    cropUrl: true,
                    panel: { select: { cropUrl: true } },
                },
            });

            if (appearance) {
                sourceUrl = appearance.cropUrl ?? appearance.panel?.cropUrl ?? null;
                sourceType = sourceUrl ? 'appearance' : null;
                sourceId = appearance.id;
            }
        }

        if (!sourceUrl || !sourceType) {
            missing += 1;
            console.log(`- ${character.name}: missing reference or appearance source`);
            continue;
        }

        if (dryRun) {
            console.log(`- ${character.name}: would embed from ${sourceType} ${sourceId}`);
            continue;
        }

        try {
            const base64 = await getFileAsBase64(sourceUrl);
            const values = await extractColorEmbeddingFromBase64(base64);
            await storeEmbedding({
                model: DEFAULT_EMBEDDING_MODEL_V2,
                values,
                entityType: 'series-character',
                entityId: character.id,
                meta: {
                    sourceType,
                    sourceId,
                    seriesId: character.seriesId,
                },
            });
            created += 1;
        } catch (error) {
            console.log(`- ${character.name}: failed to embed`, error);
        }
    }

    if (dryRun) {
        console.log('✅ Dry-run complete. No embeddings created.');
        return;
    }

    console.log('✅ Embedding backfill complete.');
    console.log(`   - Created: ${created}`);
    console.log(`   - Skipped: ${skipped}`);
    console.log(`   - Missing source: ${missing}`);
}

main()
    .catch((error) => {
        console.error('❌ Backfill failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
