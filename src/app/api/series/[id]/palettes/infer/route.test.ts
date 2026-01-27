import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { POST } from './route';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { inferPaletteCandidatesForSeries } from '@/lib/characters/palette-inference';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        series: { findFirst: vi.fn() },
    },
}));

vi.mock('@/lib/characters/palette-inference', () => ({
    inferPaletteCandidatesForSeries: vi.fn(),
}));

const requireSessionMock = vi.mocked(requireSession);
const prismaMock = vi.mocked(prisma, { deep: true });
const inferMock = vi.mocked(inferPaletteCandidatesForSeries);

describe('series palette inference route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns candidates for a series', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.series.findFirst.mockResolvedValue({ id: 'series-1' });
        inferMock.mockResolvedValue([
            {
                seriesCharacterId: 'char-1',
                variantId: null,
                characterName: 'Alpha',
                variantName: null,
                hairColor: '#111111',
                eyeColor: '#222222',
                skinTone: '#333333',
                outfits: [],
                confidence: 0.8,
                source: 'reference-asset',
                referenceAssetId: 'asset-1',
                referenceAssetUrl: '/uploads/asset-1.png',
            },
        ]);

        const request = new NextRequest('http://localhost/api/series/series-1/palettes/infer', {
            method: 'POST',
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'series-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.candidates).toHaveLength(1);
        expect(data.candidates[0].seriesCharacterId).toBe('char-1');
    });
});
