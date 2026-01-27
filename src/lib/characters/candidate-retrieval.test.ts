import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { findSeriesCharacterCandidates } from './candidate-retrieval';

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        embedding: {
            findMany: vi.fn(),
        },
        seriesCharacter: {
            findMany: vi.fn(),
        },
    },
}));

describe('findSeriesCharacterCandidates', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('filters embeddings to the requested series', async () => {
        const embeddingFindMany = prisma.embedding.findMany as unknown as ReturnType<typeof vi.fn>;
        const characterFindMany = prisma.seriesCharacter.findMany as unknown as ReturnType<typeof vi.fn>;

        embeddingFindMany.mockResolvedValue([
            { id: 'emb-1', entityId: 'char-1', values: [1, 0] },
            { id: 'emb-2', entityId: 'char-2', values: [0, 1] },
        ]);
        characterFindMany.mockResolvedValue([{ id: 'char-1' }]);

        const results = await findSeriesCharacterCandidates({
            seriesId: 'series-1',
            values: [1, 0],
            model: 'panel-appearance-v1',
        });

        expect(results).toHaveLength(1);
        expect(results[0].seriesCharacterId).toBe('char-1');
    });
});
