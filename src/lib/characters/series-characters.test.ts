import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterPalette, CharacterVariant } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
    createCharacterVariant,
    normalizePaletteInput,
    saveCharacterPalette,
} from './series-characters';
import { DEFAULT_COLOR, DEFAULT_SKIN_TONE } from './character-profile';

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        characterVariant: {
            create: vi.fn(),
            update: vi.fn(),
            findMany: vi.fn(),
        },
        characterPalette: {
            create: vi.fn(),
        },
    },
}));

describe('series character helpers', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('normalizes palette defaults', () => {
        const normalized = normalizePaletteInput({});

        expect(normalized.hairColor).toBe(DEFAULT_COLOR);
        expect(normalized.eyeColor).toBe(DEFAULT_COLOR);
        expect(normalized.skinTone).toBe(DEFAULT_SKIN_TONE);
        expect(normalized.outfits).toEqual([{ name: 'Default', primary: DEFAULT_COLOR }]);
    });

    it('creates character variants', async () => {
        const createMock = prisma.characterVariant.create as unknown as ReturnType<typeof vi.fn>;
        createMock.mockResolvedValue({ id: 'variant-1' } as CharacterVariant);

        await createCharacterVariant('character-1', { name: 'Timeskip' });

        expect(createMock).toHaveBeenCalledWith({
            data: {
                seriesCharacterId: 'character-1',
                name: 'Timeskip',
                notes: null,
            },
        });
    });

    it('requires a palette owner', async () => {
        await expect(saveCharacterPalette({ palette: { hairColor: '#111111' } }))
            .rejects
            .toThrow('Palette must belong to a series character or variant.');
    });

    it('persists palettes for series characters', async () => {
        const createMock = prisma.characterPalette.create as unknown as ReturnType<typeof vi.fn>;
        createMock.mockResolvedValue({ id: 'palette-1' } as CharacterPalette);

        await saveCharacterPalette({
            seriesCharacterId: 'character-1',
            palette: { hairColor: '#111111', eyeColor: '#222222' },
        });

        expect(createMock).toHaveBeenCalledWith({
            data: expect.objectContaining({
                seriesCharacterId: 'character-1',
                variantId: null,
                hairColor: '#111111',
                eyeColor: '#222222',
            }),
        });
    });
});
