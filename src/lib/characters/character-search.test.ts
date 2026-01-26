import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockJson = (data: unknown) => ({
    ok: true,
    json: vi.fn().mockResolvedValue(data),
});

const buildAniListResponse = (title: string, names: string[]) => ({
    data: {
        Page: {
            media: [
                {
                    title: { english: title, romaji: title, native: title },
                    format: 'TV',
                    genres: ['Action'],
                    siteUrl: 'https://anilist.co/anime/1',
                    characters: {
                        edges: names.map(() => ({ role: 'MAIN' })),
                        nodes: names.map((name, index) => ({
                            name: { full: name },
                            description: `desc-${index}`,
                            image: { large: `https://images.test/${index}.jpg` },
                            siteUrl: `https://anilist.co/character/${index}`,
                        })),
                    },
                },
            ],
        },
    },
});

const buildKitsuSearchResponse = (id: string, title: string) => ({
    data: [
        {
            id,
            attributes: {
                canonicalTitle: title,
                slug: title.toLowerCase().replace(/\s+/g, '-'),
            },
        },
    ],
});

const buildKitsuCharactersResponse = (names: string[]) => ({
    included: names.map((name, index) => ({
        id: String(index),
        attributes: {
            name,
            description: `kitsu-${index}`,
            image: { original: `https://kitsu.test/${index}.jpg` },
        },
    })),
});

const loadSearchModule = async () => {
    vi.resetModules();
    return await import('./character-search');
};

describe('character-search alignment', () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('skips mismatched sources when titles do not align', async () => {
        fetchMock.mockImplementation((url: string) => {
            if (url === 'https://graphql.anilist.co') {
                return Promise.resolve(mockJson(buildAniListResponse('Naruto', ['Naruto Uzumaki'])));
            }
            if (url.includes('/relationships/characters')) {
                return Promise.resolve(mockJson(buildKitsuCharactersResponse(['Ichigo Kurosaki'])));
            }
            if (url.startsWith('https://kitsu.io/api/edge/anime')) {
                return Promise.resolve(mockJson(buildKitsuSearchResponse('1', 'Bleach')));
            }
            if (url.startsWith('https://en.wikipedia.org/w/rest.php/v1/search/title')) {
                return Promise.resolve(mockJson({ pages: [] }));
            }
            throw new Error(`Unhandled fetch ${url}`);
        });

        const { searchCharactersOnline } = await loadSearchModule();
        const result = await searchCharactersOnline('Naruto', 5, {
            useImageColors: false,
            enableFallbacks: false,
            mediaType: 'anime',
        });

        expect(result.characters).toHaveLength(1);
        expect(result.characters[0].name.toLowerCase()).toContain('naruto');
        expect(result.sources.some(source => source.source === 'Kitsu')).toBe(false);
        expect(result.seriesName).toBe('Naruto');
    });

    it('merges aligned sources and de-duplicates reversed names', async () => {
        fetchMock.mockImplementation((url: string) => {
            if (url === 'https://graphql.anilist.co') {
                return Promise.resolve(mockJson(buildAniListResponse('Naruto', ['Sakura Haruno', 'Naruto Uzumaki'])));
            }
            if (url.includes('/relationships/characters')) {
                return Promise.resolve(mockJson(buildKitsuCharactersResponse(['Haruno, Sakura', 'Kakashi Hatake'])));
            }
            if (url.startsWith('https://kitsu.io/api/edge/anime')) {
                return Promise.resolve(mockJson(buildKitsuSearchResponse('1', 'Naruto')));
            }
            if (url.startsWith('https://en.wikipedia.org/w/rest.php/v1/search/title')) {
                return Promise.resolve(mockJson({ pages: [] }));
            }
            throw new Error(`Unhandled fetch ${url}`);
        });

        const { searchCharactersOnline } = await loadSearchModule();
        const result = await searchCharactersOnline('Naruto', 10, {
            useImageColors: false,
            enableFallbacks: false,
            mediaType: 'anime',
        });

        expect(result.characters).toHaveLength(3);
        expect(result.sources.some(source => source.source === 'Kitsu')).toBe(true);
        const sakuraCount = result.characters.filter(character =>
            character.name.toLowerCase().includes('sakura')
        ).length;
        expect(sakuraCount).toBe(1);
    });

    it('respects mediaType when querying AniList', async () => {
        const aniListTypes: string[] = [];
        fetchMock.mockImplementation((url: string, options?: RequestInit) => {
            if (url === 'https://graphql.anilist.co') {
                const body = JSON.parse(String(options?.body || '{}'));
                aniListTypes.push(body.variables?.type);
                return Promise.resolve(mockJson(buildAniListResponse('Berserk', ['Guts'])));
            }
            if (url.startsWith('https://kitsu.io/api/edge/manga')) {
                return Promise.resolve(mockJson({ data: [] }));
            }
            if (url.startsWith('https://en.wikipedia.org/w/rest.php/v1/search/title')) {
                return Promise.resolve(mockJson({ pages: [] }));
            }
            throw new Error(`Unhandled fetch ${url}`);
        });

        const { searchCharactersOnline } = await loadSearchModule();
        await searchCharactersOnline('Berserk', 5, {
            useImageColors: false,
            enableFallbacks: false,
            mediaType: 'manga',
        });

        expect(aniListTypes).toEqual(['MANGA']);
    });
});
