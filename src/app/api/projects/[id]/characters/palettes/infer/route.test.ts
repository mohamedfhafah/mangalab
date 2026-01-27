import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { POST } from './route';
import { requireProject, requireSession } from '@/lib/api/guards';
import { inferPaletteCandidatesForSeries } from '@/lib/characters/palette-inference';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
    requireProject: vi.fn(),
}));

vi.mock('@/lib/characters/palette-inference', () => ({
    inferPaletteCandidatesForSeries: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        characterPalette: {
            findMany: vi.fn(),
        },
    },
}));

const requireSessionMock = vi.mocked(requireSession);
const requireProjectMock = vi.mocked(requireProject);
const inferPaletteMock = vi.mocked(inferPaletteCandidatesForSeries);
const prismaMock = vi.mocked(prisma, { deep: true });

describe('palette inference route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('filters candidates that already have palettes', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        requireProjectMock.mockResolvedValue({ project: { seriesId: 'series-1' } });

        inferPaletteMock.mockResolvedValue([
            {
                seriesCharacterId: 'char-1',
                variantId: null,
                characterName: 'Alpha',
                variantName: null,
                hairColor: '#111111',
                eyeColor: '#222222',
                skinTone: '#333333',
                outfits: [],
                confidence: 0.9,
                source: 'reference-asset',
                referenceAssetId: 'asset-1',
                referenceAssetUrl: '/uploads/asset-1.png',
            },
            {
                seriesCharacterId: 'char-2',
                variantId: 'variant-1',
                characterName: 'Beta',
                variantName: 'Alt',
                hairColor: '#aaaaaa',
                eyeColor: '#bbbbbb',
                skinTone: '#cccccc',
                outfits: [],
                confidence: 0.8,
                source: 'reference-asset',
                referenceAssetId: 'asset-2',
                referenceAssetUrl: '/uploads/asset-2.png',
            },
        ]);

        prismaMock.characterPalette.findMany.mockResolvedValue([
            { seriesCharacterId: 'char-1', variantId: null },
        ]);

        const request = new NextRequest('http://localhost/api/projects/project-1/characters/palettes/infer', {
            method: 'POST',
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'project-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.candidates).toHaveLength(1);
        expect(data.candidates[0].seriesCharacterId).toBe('char-2');
    });
});
