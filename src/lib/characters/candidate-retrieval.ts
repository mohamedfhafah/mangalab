import { prisma } from '@/lib/db/prisma';
import { normalizeEmbeddingValues } from '@/lib/characters/embedding-store';

export type CandidateMatch = {
    seriesCharacterId: string;
    score: number;
    embeddingId: string;
};

const cosineSimilarity = (a: number[], b: number[]): number => {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i += 1) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

export async function findSeriesCharacterCandidates(params: {
    seriesId: string;
    values: number[];
    model: string;
    limit?: number;
}): Promise<CandidateMatch[]> {
    const values = normalizeEmbeddingValues(params.values);
    const limit = Math.max(1, Math.min(params.limit ?? 5, 50));

    const embeddings = await prisma.embedding.findMany({
        where: {
            entityType: 'series-character',
            model: params.model,
        },
        select: {
            id: true,
            entityId: true,
            values: true,
        },
    });

    const entityIds = embeddings
        .map(entry => entry.entityId)
        .filter((id): id is string => Boolean(id));

    if (entityIds.length === 0) return [];

    const validCharacters = await prisma.seriesCharacter.findMany({
        where: {
            id: { in: entityIds },
            seriesId: params.seriesId,
        },
        select: { id: true },
    });

    const validSet = new Set(validCharacters.map(entry => entry.id));

    const scored = embeddings
        .filter(entry => entry.entityId && validSet.has(entry.entityId))
        .map(entry => {
            const vector = Array.isArray(entry.values)
                ? entry.values.map((value) => Number(value))
                : [];
            const score = vector.length === values.length ? cosineSimilarity(values, vector) : 0;
            return {
                seriesCharacterId: entry.entityId as string,
                score,
                embeddingId: entry.id,
            };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

    return scored;
}
