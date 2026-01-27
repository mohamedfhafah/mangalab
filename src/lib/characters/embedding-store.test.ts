import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Embedding } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
    findSimilarEmbeddings,
    normalizeEmbeddingValues,
    storeEmbedding,
} from './embedding-store';

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        embedding: {
            create: vi.fn(),
            findMany: vi.fn(),
        },
        $executeRawUnsafe: vi.fn(),
        $queryRawUnsafe: vi.fn(),
    },
}));

describe('embedding-store', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('normalizes embedding values', () => {
        expect(normalizeEmbeddingValues([0, 1, -1])).toEqual([0, 1, -1]);
        expect(() => normalizeEmbeddingValues([])).toThrow('Embedding values must be a non-empty array.');
    });

    it('stores embeddings in JSON fallback mode', async () => {
        const createMock = prisma.embedding.create as unknown as ReturnType<typeof vi.fn>;
        createMock.mockResolvedValue({ id: 'embed-1' } as Embedding);

        await storeEmbedding({ model: 'test', values: [0.1, 0.2, 0.3] }, 'json');

        expect(createMock).toHaveBeenCalledWith({
            data: {
                model: 'test',
                dims: 3,
                values: [0.1, 0.2, 0.3],
                meta: null,
                entityType: null,
                entityId: null,
            },
        });
    });

    it('scores embeddings with cosine similarity', async () => {
        const findManyMock = prisma.embedding.findMany as unknown as ReturnType<typeof vi.fn>;
        findManyMock.mockResolvedValue([
            { id: 'a', values: [1, 0] },
            { id: 'b', values: [0, 1] },
        ]);

        const results = await findSimilarEmbeddings({
            values: [1, 0],
            limit: 2,
            backend: 'json',
        });

        expect(results[0].id).toBe('a');
        expect(results[0].score).toBeGreaterThan(results[1].score);
    });
});
