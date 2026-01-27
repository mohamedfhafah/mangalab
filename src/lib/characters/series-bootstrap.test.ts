import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JobStatus } from '@prisma/client';

import { prisma } from '@/lib/db/prisma';
import { confirmPalette, inferPaletteCandidatesForSeries } from '@/lib/characters/palette-inference';
import { searchCharactersOnline } from '@/lib/characters/character-search';
import {
    queueSeriesBootstrapJob,
    runSeriesBootstrapJob,
    shouldQueueSeriesBootstrap,
} from './series-bootstrap';

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        seriesBootstrapJob: {
            findUnique: vi.fn(),
            findFirst: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
        },
        series: {
            findUnique: vi.fn(),
        },
        seriesCharacter: {
            count: vi.fn(),
            createMany: vi.fn(),
            findMany: vi.fn(),
        },
        referenceAsset: {
            findMany: vi.fn(),
            createMany: vi.fn(),
        },
        characterPalette: {
            findMany: vi.fn(),
        },
        embedding: {
            findFirst: vi.fn(),
        },
    },
}));

vi.mock('@/lib/characters/character-search', () => ({
    searchCharactersOnline: vi.fn(),
}));

vi.mock('@/lib/characters/palette-inference', () => ({
    confirmPalette: vi.fn(),
    inferPaletteCandidatesForSeries: vi.fn(),
}));

vi.mock('@/lib/storage', () => ({
    getFileAsBase64: vi.fn(),
}));

vi.mock('@/lib/characters/embedding-extraction', () => ({
    DEFAULT_EMBEDDING_MODEL_V1: 'embed-v1',
    DEFAULT_EMBEDDING_MODEL_V2: 'embed-v2',
    extractAppearanceEmbedding: vi.fn(),
    resolveAppearanceEmbeddingModel: vi.fn(() => 'embed-v1'),
}));

vi.mock('@/lib/characters/embedding-store', () => ({
    storeEmbedding: vi.fn(),
}));

const prismaMock = vi.mocked(prisma, { deep: true });
const searchMock = vi.mocked(searchCharactersOnline);
const confirmPaletteMock = vi.mocked(confirmPalette);
const inferPalettesMock = vi.mocked(inferPaletteCandidatesForSeries);

describe('series bootstrap queue', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('allows force queue when characters exist', async () => {
        prismaMock.seriesCharacter.count.mockResolvedValueOnce(2);
        prismaMock.seriesBootstrapJob.findFirst.mockResolvedValueOnce(null);

        await expect(shouldQueueSeriesBootstrap('series-1')).resolves.toBe(false);

        prismaMock.seriesCharacter.count.mockResolvedValueOnce(2);
        prismaMock.seriesBootstrapJob.findFirst.mockResolvedValueOnce(null);
        await expect(shouldQueueSeriesBootstrap('series-1', { force: true })).resolves.toBe(true);
    });

    it('stores force metadata when manually queued', async () => {
        prismaMock.seriesCharacter.count.mockResolvedValueOnce(0);
        prismaMock.seriesBootstrapJob.findFirst.mockResolvedValueOnce(null);
        prismaMock.seriesBootstrapJob.create.mockResolvedValueOnce({ id: 'job-1' });

        await queueSeriesBootstrapJob({ seriesId: 'series-1', force: true });

        expect(prismaMock.seriesBootstrapJob.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                seriesId: 'series-1',
                status: JobStatus.QUEUED,
                metadata: expect.objectContaining({
                    force: true,
                    note: 'Manual bootstrap queued',
                }),
            }),
        }));
    });
});

describe('series bootstrap run', () => {
    beforeEach(() => {
        vi.clearAllMocks();

        prismaMock.seriesBootstrapJob.findUnique.mockResolvedValue({
            id: 'job-1',
            status: JobStatus.QUEUED,
            seriesId: 'series-1',
            projectId: null,
            metadata: {},
        });
        prismaMock.seriesBootstrapJob.update.mockResolvedValue({ id: 'job-1' });

        prismaMock.series.findUnique.mockResolvedValue({ id: 'series-1', name: 'Test Series' });
        prismaMock.seriesCharacter.count.mockResolvedValue(0);
        prismaMock.seriesCharacter.createMany.mockResolvedValue({ count: 1 });
        prismaMock.seriesCharacter.findMany.mockResolvedValue([
            { id: 'char-1', name: 'Sakura Haruno' },
        ]);
        prismaMock.referenceAsset.findMany.mockResolvedValue([]);
        prismaMock.referenceAsset.createMany.mockResolvedValue({ count: 0 });
        prismaMock.characterPalette.findMany.mockResolvedValue([]);
        prismaMock.embedding.findFirst.mockResolvedValue(null);

        inferPalettesMock.mockResolvedValue([]);
        confirmPaletteMock.mockResolvedValue({ id: 'palette-1' } as never);
        searchMock.mockResolvedValue({
            seriesName: 'Test Series',
            artStyle: 'anime',
            sources: [{ source: 'AniList', url: 'https://anilist.co/anime/1' }],
            characters: [
                {
                    name: 'Sakura Haruno',
                    description: 'desc',
                    aliases: [],
                    hairColor: '#111111',
                    eyeColor: '#222222',
                    skinTone: '#333333',
                    outfits: [{ name: 'Default', primary: '#111111' }],
                    features: 'scar',
                    referenceImageUrl: null,
                    sources: [],
                    colorMeta: null,
                },
                {
                    name: '  Sakura Haruno ',
                    description: 'desc-2',
                    aliases: [],
                    hairColor: '#111111',
                    eyeColor: '#222222',
                    skinTone: '#333333',
                    outfits: [{ name: 'Default', primary: '#111111' }],
                    features: null,
                    referenceImageUrl: null,
                    sources: [],
                    colorMeta: null,
                },
            ],
        });
    });

    it('normalizes search results and persists palettes', async () => {
        await runSeriesBootstrapJob('job-1');

        const createArgs = prismaMock.seriesCharacter.createMany.mock.calls[0]?.[0];
        expect(createArgs?.data).toHaveLength(1);
        expect(createArgs?.data[0].name).toBe('Sakura Haruno');

        expect(confirmPaletteMock).toHaveBeenCalledWith(expect.objectContaining({
            source: 'bootstrap-text',
            seriesCharacterId: 'char-1',
        }));

        const statusUpdates = prismaMock.seriesBootstrapJob.update.mock.calls
            .map(call => call[0]?.data?.status)
            .filter(Boolean);
        expect(statusUpdates).toContain(JobStatus.RUNNING);
        expect(statusUpdates).toContain(JobStatus.COMPLETED);
    });
});
