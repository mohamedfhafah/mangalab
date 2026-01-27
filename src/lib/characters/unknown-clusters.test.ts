import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { storeEmbedding } from './embedding-store';
import { assignUnknownClustersForPage, promoteUnknownCluster } from './unknown-clusters';

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        page: { findUnique: vi.fn() },
        characterAppearance: { findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
        unknownCluster: { findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
        embedding: { update: vi.fn() },
        seriesCharacter: { findUnique: vi.fn(), create: vi.fn() },
        $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
    },
}));

vi.mock('./embedding-store', async () => {
    const actual = await vi.importActual<typeof import('./embedding-store')>('./embedding-store');
    return {
        ...actual,
        storeEmbedding: vi.fn(),
    };
});

describe('unknown-clusters', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 0 when page has no series', async () => {
        const findUnique = prisma.page.findUnique as unknown as ReturnType<typeof vi.fn>;
        findUnique.mockResolvedValue({ project: { seriesId: null } });

        const result = await assignUnknownClustersForPage('page-1');

        expect(result).toBe(0);
        expect(prisma.characterAppearance.findMany).not.toHaveBeenCalled();
    });

    it('promotes a cluster and stores a series-character embedding', async () => {
        const clusterFindUnique = prisma.unknownCluster.findUnique as unknown as ReturnType<typeof vi.fn>;
        const seriesFindUnique = prisma.seriesCharacter.findUnique as unknown as ReturnType<typeof vi.fn>;
        const seriesCreate = prisma.seriesCharacter.create as unknown as ReturnType<typeof vi.fn>;
        const transaction = prisma.$transaction as unknown as ReturnType<typeof vi.fn>;
        const embeddingStore = storeEmbedding as unknown as ReturnType<typeof vi.fn>;

        clusterFindUnique.mockResolvedValue({
            id: 'cluster-1',
            seriesId: 'series-1',
            status: 'ACTIVE',
            embedding: { model: 'panel-appearance-v1', values: [0.5, 0.5] },
        });
        seriesFindUnique.mockResolvedValue(null);
        seriesCreate.mockResolvedValue({ id: 'char-1' });
        embeddingStore.mockResolvedValue({ id: 'emb-1' });
        transaction.mockResolvedValue([]);

        const result = await promoteUnknownCluster({
            clusterId: 'cluster-1',
            seriesId: 'series-1',
            name: 'Light',
        });

        expect(result.seriesCharacterId).toBe('char-1');
        expect(embeddingStore).toHaveBeenCalledWith(expect.objectContaining({
            entityType: 'series-character',
            entityId: 'char-1',
        }));
        expect(prisma.characterAppearance.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { unknownClusterId: 'cluster-1' },
        }));
        expect(prisma.unknownCluster.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'cluster-1' },
        }));
    });
});
