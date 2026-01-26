import { describe, expect, it } from 'vitest';
import {
    DEFAULT_COLOR,
    DEFAULT_SKIN_TONE,
    deriveColorMetaFromValues,
    normalizeProfileInput,
} from '@/lib/characters/character-profile';

describe('character profile color metadata', () => {
    it('marks missing colors as unknown', () => {
        const profile = normalizeProfileInput({ name: 'Test' });
        expect(profile).not.toBeNull();
        expect(profile?.hairColor).toBe(DEFAULT_COLOR);
        expect(profile?.eyeColor).toBe(DEFAULT_COLOR);
        expect(profile?.skinTone).toBe(DEFAULT_SKIN_TONE);
        expect(profile?.colorMeta.hairColor.explicit).toBe(false);
        expect(profile?.colorMeta.eyeColor.explicit).toBe(false);
        expect(profile?.colorMeta.skinTone.explicit).toBe(false);
        expect(profile?.colorMeta.outfits.explicit).toBe(false);
    });

    it('respects explicit color flags even when default', () => {
        const profile = normalizeProfileInput({
            name: 'GreyHair',
            hairColor: DEFAULT_COLOR,
            colorMeta: { hairColor: { explicit: true } },
        });
        expect(profile?.hairColor).toBe(DEFAULT_COLOR);
        expect(profile?.colorMeta.hairColor.explicit).toBe(true);
    });

    it('infers explicitness from stored values when metadata missing', () => {
        const meta = deriveColorMetaFromValues({
            hairColor: DEFAULT_COLOR,
            eyeColor: '#123456',
            skinTone: DEFAULT_SKIN_TONE,
            outfits: [{ name: 'Default', primary: DEFAULT_COLOR }],
        });

        expect(meta.hairColor.explicit).toBe(false);
        expect(meta.eyeColor.explicit).toBe(true);
        expect(meta.skinTone.explicit).toBe(false);
        expect(meta.outfits.explicit).toBe(false);
    });

    it('normalizes aliases and removes duplicates', () => {
        const profile = normalizeProfileInput({
            name: 'Naruto',
            aliases: 'Naruto, The Hero, the hero, Uzumaki Naruto',
        });

        expect(profile?.aliases).toEqual(['The Hero', 'Uzumaki Naruto']);
    });
});
