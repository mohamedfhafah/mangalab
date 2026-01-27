import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { normalizeEmbeddingValues, storeEmbedding } from '@/lib/characters/embedding-store';

const logger = createLogger('unknown-clusters');

const DEFAULT_ASSIGN_THRESHOLD = 0.82;
const DEFAULT_MERGE_THRESHOLD = 0.92;

type ClusterVector = {
    id: string;
    embeddingId: string | null;
    model: string | null;
    values: number[];
    appearanceCount: number;
    sampleAppearanceId: string | null;
};

export type UnknownClusterSummary = {
    id: string;
    label: string | null;
    status: string;
    appearanceCount: number;
    sampleCropUrl: string | null;
    createdAt: string;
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

const blendEmbeddings = (current: number[], currentCount: number, incoming: number[]): number[] => {
    if (current.length !== incoming.length || current.length === 0) return current;
    const total = currentCount + 1;
    return current.map((value, index) => ((value * currentCount) + incoming[index]) / total);
};

const toVector = (values: unknown): number[] => {
    if (!Array.isArray(values)) return [];
    return values.map((value) => Number(value));
};

export async function listUnknownClustersForSeries(seriesId: string): Promise<UnknownClusterSummary[]> {
    const clusters = await prisma.unknownCluster.findMany({
        where: { seriesId, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        include: {
            sampleAppearance: {
                select: {
                    cropUrl: true,
                    panel: { select: { cropUrl: true } },
                },
            },
        },
    });

    return clusters.map(cluster => ({
        id: cluster.id,
        label: cluster.label,
        status: cluster.status,
        appearanceCount: cluster.appearanceCount,
        sampleCropUrl: cluster.sampleAppearance?.cropUrl ?? cluster.sampleAppearance?.panel?.cropUrl ?? null,
        createdAt: cluster.createdAt.toISOString(),
    }));
}

export async function assignUnknownClustersForPage(
    pageId: string,
    threshold: number = DEFAULT_ASSIGN_THRESHOLD
): Promise<number> {
    const page = await prisma.page.findUnique({
        where: { id: pageId },
        select: { project: { select: { seriesId: true } } },
    });

    const seriesId = page?.project.seriesId;
    if (!seriesId) return 0;

    const appearances = await prisma.characterAppearance.findMany({
        where: {
            panel: { pageId },
            status: 'UNKNOWN',
            seriesCharacterId: null,
            unknownClusterId: null,
            embeddingId: { not: null },
        },
        include: {
            embedding: true,
        },
    });

    if (appearances.length === 0) return 0;

    const clusters = await prisma.unknownCluster.findMany({
        where: { seriesId, status: 'ACTIVE' },
        include: { embedding: true },
    });

    const clusterMap = new Map<string, ClusterVector>();
    for (const cluster of clusters) {
        const values = toVector(cluster.embedding?.values);
        clusterMap.set(cluster.id, {
            id: cluster.id,
            embeddingId: cluster.embeddingId ?? null,
            model: cluster.embedding?.model ?? null,
            values,
            appearanceCount: cluster.appearanceCount,
            sampleAppearanceId: cluster.sampleAppearanceId ?? null,
        });
    }

    let assignedCount = 0;
    let labelCounter = await prisma.unknownCluster.count({ where: { seriesId } });
    const changedClusters = new Set<string>();
    const appearanceUpdates: Array<{ appearanceId: string; clusterId: string }> = [];

    for (const appearance of appearances) {
        if (!appearance.embedding) continue;
        const rawValues = toVector(appearance.embedding.values);
        if (rawValues.length === 0) continue;
        const appearanceValues = normalizeEmbeddingValues(rawValues);

        let bestCluster: ClusterVector | null = null;
        let bestScore = -1;

        for (const cluster of clusterMap.values()) {
            if (cluster.model && appearance.embedding.model && cluster.model !== appearance.embedding.model) continue;
            const score = cosineSimilarity(appearanceValues, cluster.values);
            if (score > bestScore) {
                bestScore = score;
                bestCluster = cluster;
            }
        }

        if (bestCluster && bestScore >= threshold && bestCluster.values.length > 0) {
            bestCluster.values = blendEmbeddings(bestCluster.values, bestCluster.appearanceCount, appearanceValues);
            bestCluster.appearanceCount += 1;
            if (!bestCluster.sampleAppearanceId) {
                bestCluster.sampleAppearanceId = appearance.id;
            }
            changedClusters.add(bestCluster.id);
            appearanceUpdates.push({ appearanceId: appearance.id, clusterId: bestCluster.id });
            assignedCount += 1;
            continue;
        }

        labelCounter += 1;
        const label = `Cluster ${labelCounter}`;
        const cluster = await prisma.unknownCluster.create({
            data: {
                seriesId,
                label,
                status: 'ACTIVE',
                appearanceCount: 1,
                sampleAppearanceId: appearance.id,
            },
        });

        const embedding = await storeEmbedding({
            model: appearance.embedding.model,
            values: appearanceValues,
            entityType: 'unknown-cluster',
            entityId: cluster.id,
            meta: { source: 'appearance', appearanceId: appearance.id },
        });

        await prisma.unknownCluster.update({
            where: { id: cluster.id },
            data: { embeddingId: embedding.id },
        });

        await prisma.characterAppearance.update({
            where: { id: appearance.id },
            data: { unknownClusterId: cluster.id },
        });

        clusterMap.set(cluster.id, {
            id: cluster.id,
            embeddingId: embedding.id,
            model: appearance.embedding.model,
            values: appearanceValues,
            appearanceCount: 1,
            sampleAppearanceId: appearance.id,
        });

        assignedCount += 1;
    }

    if (appearanceUpdates.length > 0 || changedClusters.size > 0) {
        const operations = [];

        for (const update of appearanceUpdates) {
            operations.push(
                prisma.characterAppearance.update({
                    where: { id: update.appearanceId },
                    data: { unknownClusterId: update.clusterId },
                })
            );
        }

        for (const clusterId of changedClusters) {
            const cluster = clusterMap.get(clusterId);
            if (!cluster) continue;
            operations.push(
                prisma.unknownCluster.update({
                    where: { id: clusterId },
                    data: {
                        appearanceCount: cluster.appearanceCount,
                        ...(cluster.sampleAppearanceId ? { sampleAppearanceId: cluster.sampleAppearanceId } : {}),
                    },
                })
            );
            if (cluster.embeddingId && cluster.values.length > 0) {
                operations.push(
                    prisma.embedding.update({
                        where: { id: cluster.embeddingId },
                        data: { values: cluster.values },
                    })
                );
            }
        }

        if (operations.length > 0) {
            await prisma.$transaction(operations);
        }
    }

    logger.debug(`Grouped ${assignedCount} appearances into unknown clusters for page ${pageId}`);

    return assignedCount;
}

export async function promoteUnknownCluster(params: {
    clusterId: string;
    seriesId: string;
    name: string;
    description?: string | null;
    aliases?: string[] | null;
    features?: string | null;
}): Promise<{ seriesCharacterId: string }> {
    const cluster = await prisma.unknownCluster.findUnique({
        where: { id: params.clusterId },
        include: { embedding: true },
    });

    if (!cluster || cluster.seriesId !== params.seriesId) {
        throw new Error('Cluster not found');
    }

    if (cluster.status !== 'ACTIVE') {
        throw new Error('Cluster is not active');
    }

    const existing = await prisma.seriesCharacter.findUnique({
        where: { seriesId_name: { seriesId: params.seriesId, name: params.name } },
    });

    const seriesCharacter = existing ?? await prisma.seriesCharacter.create({
        data: {
            seriesId: params.seriesId,
            name: params.name,
            description: params.description ?? null,
            aliases: params.aliases ?? [],
            features: params.features ?? null,
        },
    });

    if (cluster.embedding) {
        const rawValues = toVector(cluster.embedding.values);
        if (rawValues.length > 0) {
            await storeEmbedding({
                model: cluster.embedding.model,
                values: normalizeEmbeddingValues(rawValues),
                entityType: 'series-character',
                entityId: seriesCharacter.id,
                meta: { source: 'unknown-cluster', clusterId: cluster.id },
            });
        }
    }

    await prisma.$transaction([
        prisma.characterAppearance.updateMany({
            where: { unknownClusterId: cluster.id },
            data: {
                unknownClusterId: null,
                seriesCharacterId: seriesCharacter.id,
                status: 'MATCHED',
            },
        }),
        prisma.unknownCluster.update({
            where: { id: cluster.id },
            data: {
                status: 'PROMOTED',
                promotedCharacterId: seriesCharacter.id,
            },
        }),
    ]);

    logger.debug(`Promoted unknown cluster ${cluster.id} to series character ${seriesCharacter.id}`);

    return { seriesCharacterId: seriesCharacter.id };
}

export async function mergeUnknownClusters(primaryId: string, secondaryId: string): Promise<void> {
    if (primaryId === secondaryId) {
        throw new Error('Cluster IDs must be different');
    }

    const clusters = await prisma.unknownCluster.findMany({
        where: { id: { in: [primaryId, secondaryId] } },
        include: { embedding: true },
    });

    const primary = clusters.find(cluster => cluster.id === primaryId);
    const secondary = clusters.find(cluster => cluster.id === secondaryId);

    if (!primary || !secondary) {
        throw new Error('Cluster not found');
    }

    if (primary.seriesId !== secondary.seriesId) {
        throw new Error('Clusters belong to different series');
    }

    if (primary.status !== 'ACTIVE' || secondary.status !== 'ACTIVE') {
        throw new Error('Clusters must be active to merge');
    }

    const primaryValues = toVector(primary.embedding?.values);
    const secondaryValues = toVector(secondary.embedding?.values);
    const mergedValues = (primaryValues.length === secondaryValues.length && primaryValues.length > 0)
        ? primaryValues.map((value, index) => (
            (value * primary.appearanceCount + secondaryValues[index] * secondary.appearanceCount) /
            (primary.appearanceCount + secondary.appearanceCount)
        ))
        : primaryValues;

    const mergedCount = primary.appearanceCount + secondary.appearanceCount;
    const sampleAppearanceId = primary.sampleAppearanceId ?? secondary.sampleAppearanceId ?? null;

    const operations = [
        prisma.characterAppearance.updateMany({
            where: { unknownClusterId: secondary.id },
            data: { unknownClusterId: primary.id },
        }),
        prisma.unknownCluster.update({
            where: { id: primary.id },
            data: {
                appearanceCount: mergedCount,
                ...(sampleAppearanceId ? { sampleAppearanceId } : {}),
            },
        }),
        prisma.unknownCluster.update({
            where: { id: secondary.id },
            data: {
                status: 'MERGED',
                mergedIntoId: primary.id,
            },
        }),
    ];

    if (primary.embeddingId && mergedValues.length > 0) {
        operations.push(
            prisma.embedding.update({
                where: { id: primary.embeddingId },
                data: { values: mergedValues },
            })
        );
    }

    await prisma.$transaction(operations);
}

export async function autoMergeUnknownClusters(
    seriesId: string,
    threshold: number = DEFAULT_MERGE_THRESHOLD
): Promise<number> {
    const clusters = await prisma.unknownCluster.findMany({
        where: { seriesId, status: 'ACTIVE' },
        include: { embedding: true },
    });

    const candidates = clusters
        .map(cluster => ({
            id: cluster.id,
            model: cluster.embedding?.model ?? null,
            values: toVector(cluster.embedding?.values),
        }))
        .filter(cluster => cluster.values.length > 0);

    const pairs: Array<{ primaryId: string; secondaryId: string; score: number }> = [];

    for (let i = 0; i < candidates.length; i += 1) {
        for (let j = i + 1; j < candidates.length; j += 1) {
            const a = candidates[i];
            const b = candidates[j];
            if (a.model && b.model && a.model !== b.model) continue;
            const score = cosineSimilarity(a.values, b.values);
            if (score >= threshold) {
                pairs.push({ primaryId: a.id, secondaryId: b.id, score });
            }
        }
    }

    pairs.sort((a, b) => b.score - a.score);

    const merged = new Set<string>();
    let mergedCount = 0;

    for (const pair of pairs) {
        if (merged.has(pair.primaryId) || merged.has(pair.secondaryId)) continue;
        await mergeUnknownClusters(pair.primaryId, pair.secondaryId);
        merged.add(pair.secondaryId);
        mergedCount += 1;
    }

    if (mergedCount > 0) {
        logger.debug(`Auto-merged ${mergedCount} unknown clusters for series ${seriesId}`);
    }

    return mergedCount;
}
