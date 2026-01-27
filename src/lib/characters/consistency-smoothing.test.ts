import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { applyConsistencySmoothingForPage } from './consistency-smoothing';

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        page: { findUnique: vi.fn(), findMany: vi.fn() },
        characterAppearance: { findMany: vi.fn(), update: vi.fn() },
        $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
    },
}));

describe('applyConsistencySmoothingForPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('promotes review appearances when neighbors support the match', async () => {
        const pageFindUnique = prisma.page.findUnique as unknown as ReturnType<typeof vi.fn>;
        const pageFindMany = prisma.page.findMany as unknown as ReturnType<typeof vi.fn>;
        const appearanceFindMany = prisma.characterAppearance.findMany as unknown as ReturnType<typeof vi.fn>;
        const appearanceUpdate = prisma.characterAppearance.update as unknown as ReturnType<typeof vi.fn>;

        pageFindUnique.mockResolvedValue({ id: 'page-2', projectId: 'project-1', pageNumber: 2 });
        pageFindMany.mockResolvedValue([{ id: 'page-1' }, { id: 'page-3' }]);
        appearanceFindMany
            .mockResolvedValueOnce([
                { seriesCharacterId: 'char-1', confidence: 0.9 },
            ])
            .mockResolvedValueOnce([
                {
                    id: 'appearance-1',
                    panelId: 'panel-1',
                    seriesCharacterId: 'char-1',
                    status: 'REVIEW',
                    confidence: 0.4,
                },
            ]);
        appearanceUpdate.mockResolvedValue({});

        const updated = await applyConsistencySmoothingForPage('page-2');

        expect(updated).toBeGreaterThan(0);
        expect(appearanceUpdate).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'appearance-1' },
            data: expect.objectContaining({ status: 'MATCHED' }),
        }));
    });

    it('clears duplicate identities within the same panel', async () => {
        const pageFindUnique = prisma.page.findUnique as unknown as ReturnType<typeof vi.fn>;
        const pageFindMany = prisma.page.findMany as unknown as ReturnType<typeof vi.fn>;
        const appearanceFindMany = prisma.characterAppearance.findMany as unknown as ReturnType<typeof vi.fn>;
        const appearanceUpdate = prisma.characterAppearance.update as unknown as ReturnType<typeof vi.fn>;

        pageFindUnique.mockResolvedValue({ id: 'page-1', projectId: 'project-1', pageNumber: 1 });
        pageFindMany.mockResolvedValue([]);
        appearanceFindMany.mockResolvedValue([
            {
                id: 'appearance-1',
                panelId: 'panel-1',
                seriesCharacterId: 'char-1',
                status: 'MATCHED',
                confidence: 0.8,
            },
            {
                id: 'appearance-2',
                panelId: 'panel-1',
                seriesCharacterId: 'char-1',
                status: 'MATCHED',
                confidence: 0.3,
            },
        ]);
        appearanceUpdate.mockResolvedValue({});

        await applyConsistencySmoothingForPage('page-1');

        expect(appearanceUpdate).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'appearance-2' },
            data: expect.objectContaining({ seriesCharacterId: null, status: 'REVIEW' }),
        }));
    });
});
