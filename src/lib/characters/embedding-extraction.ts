import sharp from 'sharp';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { getFileAsBase64 } from '@/lib/storage';
import { storeEmbedding } from '@/lib/characters/embedding-store';

const logger = createLogger('embedding-extraction');

export const DEFAULT_EMBEDDING_MODEL_V1 = 'panel-appearance-v1';
export const DEFAULT_EMBEDDING_MODEL_V2 = 'panel-appearance-v2';

export const DEFAULT_EMBEDDING_MODEL = process.env.APPEARANCE_EMBEDDING_MODEL === DEFAULT_EMBEDDING_MODEL_V1
    ? DEFAULT_EMBEDDING_MODEL_V1
    : DEFAULT_EMBEDDING_MODEL_V2;

const DEFAULT_V1_SIZE = 8;
const DEFAULT_V2_SIZE = 12;

export const resolveAppearanceEmbeddingModel = (env: NodeJS.ProcessEnv = process.env): string => {
    const candidate = env.APPEARANCE_EMBEDDING_MODEL;
    if (candidate === DEFAULT_EMBEDDING_MODEL_V1 || candidate === DEFAULT_EMBEDDING_MODEL_V2) {
        return candidate;
    }
    return DEFAULT_EMBEDDING_MODEL_V2;
};

export async function extractEmbeddingFromBase64(base64: string, size = DEFAULT_V1_SIZE): Promise<number[]> {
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

export async function extractColorEmbeddingFromBase64(base64: string, size = DEFAULT_V2_SIZE): Promise<number[]> {
    try {
        const buffer = Buffer.from(base64.split('base64,').pop() || base64, 'base64');
        const { data, info } = await sharp(buffer)
            .resize(size, size, { fit: 'fill' })
            .raw()
            .toBuffer({ resolveWithObject: true });

        const channels = Math.max(info.channels, 1);
        const values: number[] = [];

        for (let i = 0; i < data.length; i += channels) {
            const r = data[i] ?? 0;
            const g = channels > 1 ? (data[i + 1] ?? r) : r;
            const b = channels > 2 ? (data[i + 2] ?? r) : r;
            values.push(r / 255, g / 255, b / 255);
        }

        return values;
    } catch (error) {
        logger.warn('Failed to extract color embedding, using zeros', error);
        return new Array(size * size * 3).fill(0);
    }
}

export async function extractAppearanceEmbedding(base64: string, model: string): Promise<number[]> {
    if (model === DEFAULT_EMBEDDING_MODEL_V2) {
        return extractColorEmbeddingFromBase64(base64);
    }
    return extractEmbeddingFromBase64(base64);
}

export async function ensureAppearanceEmbeddingsForPage(pageId: string): Promise<number> {
    const preferredModel = resolveAppearanceEmbeddingModel();
    const appearances = await prisma.characterAppearance.findMany({
        where: {
            panel: { pageId },
            OR: [
                { embeddingId: null },
                { embedding: { model: { not: preferredModel } } },
            ],
        },
        include: { panel: true, embedding: true },
    });

    let created = 0;

    for (const appearance of appearances) {
        const sourceUrl = appearance.cropUrl || appearance.panel.cropUrl;
        if (!sourceUrl) continue;

        try {
            const base64 = await getFileAsBase64(sourceUrl);
            const existingPrimary = await prisma.embedding.findFirst({
                where: {
                    entityType: 'appearance',
                    entityId: appearance.id,
                    model: preferredModel,
                },
                select: { id: true },
            });
            const primaryEmbedding = existingPrimary ?? await storeEmbedding({
                model: preferredModel,
                values: await extractAppearanceEmbedding(base64, preferredModel),
                entityType: 'appearance',
                entityId: appearance.id,
                meta: {
                    panelId: appearance.panelId,
                    pageId,
                },
            });

            if (appearance.embeddingId !== primaryEmbedding.id) {
                await prisma.characterAppearance.update({
                    where: { id: appearance.id },
                    data: { embeddingId: primaryEmbedding.id },
                });
            }

            if (!existingPrimary) {
                created += 1;
            }

            if (preferredModel === DEFAULT_EMBEDDING_MODEL_V2) {
                const existingV1 = await prisma.embedding.findFirst({
                    where: {
                        entityType: 'appearance',
                        entityId: appearance.id,
                        model: DEFAULT_EMBEDDING_MODEL_V1,
                    },
                    select: { id: true },
                });
                if (!existingV1) {
                    await storeEmbedding({
                        model: DEFAULT_EMBEDDING_MODEL_V1,
                        values: await extractEmbeddingFromBase64(base64),
                        entityType: 'appearance',
                        entityId: appearance.id,
                        meta: {
                            panelId: appearance.panelId,
                            pageId,
                            source: 'fallback',
                        },
                    });
                }
            }
        } catch (error) {
            logger.warn('Failed to create appearance embedding', { appearanceId: appearance.id, error });
        }
    }

    return created;
}
