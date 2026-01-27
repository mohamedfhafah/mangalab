import { describe, expect, it } from 'vitest';
import type { CharacterPalette } from '@prisma/client';
import { formatPaletteLockedPrompt } from './prompt-builder';

describe('formatPaletteLockedPrompt', () => {
    it('locks palette colors in the prompt output', () => {
        const palette = {
            id: 'pal-1',
            seriesCharacterId: 'char-1',
            variantId: null,
            label: null,
            hairColor: '#FFD700',
            eyeColor: '#3B82F6',
            skinTone: '#FDE68A',
            outfits: [{ primary: '#FF6B00', secondary: '#1E3A8A' }],
            confidence: 0.9,
            source: 'user',
            meta: null,
            createdAt: new Date(),
            updatedAt: new Date(),
        } as CharacterPalette;

        const prompt = formatPaletteLockedPrompt([
            {
                id: 'char-1',
                name: 'Naruto',
                palette,
            },
        ]);

        expect(prompt).toContain('Naruto');
        expect(prompt).toContain('#FFD700');
        expect(prompt).toContain('LOCKED');
    });
});
