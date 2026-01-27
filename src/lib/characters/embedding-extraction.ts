import sharp from 'sharp';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { getFileAsBase64 } from '@/lib/storage';
import { storeEmbedding } from '@/lib/characters/embedding-store';

const logger = createLogger('embedding-extraction');

export const DEFAULT_EMBEDDING_MODEL = 'panel-appearance-v1';

export async function extractEmbeddingFromBase64(base64: string, size = 8): Promise<number[]> {
    try {
        const buffer = Buffer.from(base64.split('base64,').pop() || base64, 'base64');
        const { data, info } = await sharp(buffer)
            .resize(size, size, { fit: 'fill' })
            .raw()
            .toBuffer({ resolveWithObject: true });

        const channels = info.channels;
        const values: number[] = [];

        for (let i = 0; i < data.length; i += channels) {
            const r = data[i] ?? 0;
            const g = data[i + 1] ?? 0;
            const b = data[i + 2] ?? 0;
            const gray = (r + g + b) / (channels >= 3 ? 3 : 1);
            values.push(gray / 255);
        }

        return values;
    } catch (error) {
        logger.warn('Failed to extract embedding, using zeros', error);
        return new Array(size * size).fill(0);
    }
}

export async function ensureAppearanceEmbeddingsForPage(pageId: string): Promise<number> {
    const appearances = await prisma.characterAppearance.findMany({
        where: { embeddingId: null, panel: { pageId } },
        include: { panel: true },
    });

    let created = 0;

    for (const appearance of appearances) {
        const sourceUrl = appearance.cropUrl || appearance.panel.cropUrl;
        if (!sourceUrl) continue;

        try {
            const base64 = await getFileAsBase64(sourceUrl);
            const values = await extractEmbeddingFromBase64(base64);
            const embedding = await storeEmbedding({
                model: DEFAULT_EMBEDDING_MODEL,
                values,
                entityType: 'appearance',
                entityId: appearance.id,
                meta: {
                    panelId: appearance.panelId,
                    pageId,
                },
            });

            await prisma.characterAppearance.update({
                where: { id: appearance.id },
                data: { embeddingId: embedding.id },
            });
            created += 1;
        } catch (error) {
            logger.warn('Failed to create appearance embedding', { appearanceId: appearance.id, error });
        }
    }

    return created;
}
