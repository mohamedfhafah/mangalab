import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { PATCH } from './route';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        series: { findFirst: vi.fn() },
        characterPalette: { findFirst: vi.fn(), update: vi.fn() },
    },
}));

const requireSessionMock = vi.mocked(requireSession);
const prismaMock = vi.mocked(prisma, { deep: true });

describe('series palette update route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('updates palette confidence and source', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.series.findFirst.mockResolvedValue({ id: 'series-1' });
        prismaMock.characterPalette.findFirst.mockResolvedValue({ id: 'palette-1' });
        prismaMock.characterPalette.update.mockResolvedValue({ id: 'palette-1' });

        const request = new NextRequest('http://localhost/api/series/series-1/palettes/palette-1', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                hairColor: '#111111',
                confidence: 0.42,
                source: 'palette-inference',
                meta: { referenceAssetId: 'asset-1' },
            }),
        });

        const response = await PATCH(request, { params: Promise.resolve({ id: 'series-1', paletteId: 'palette-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.palette.id).toBe('palette-1');
        expect(prismaMock.characterPalette.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'palette-1' },
            data: expect.objectContaining({
                confidence: 0.42,
                source: 'palette-inference',
                meta: { referenceAssetId: 'asset-1' },
            }),
        }));
    });
});
