import { describe, it, expect } from 'vitest';
import { buildReferenceFallbackMap } from './character-detection';

describe('buildReferenceFallbackMap', () => {
    it('uses extractedCharacters when available', () => {
        const map = buildReferenceFallbackMap([
            {
                imageUrl: 'https://example.com/ref.png',
                extractedCharacters: [{ name: 'Sakura' }],
            },
        ]);

        expect(map.get('sakura')).toBe('https://example.com/ref.png');
    });

    it('falls back to extractedData payloads', () => {
        const map = buildReferenceFallbackMap([
            {
                imageUrl: 'https://example.com/ref-2.png',
                extractedData: {
                    characters: [{ name: 'Naruto' }],
                },
            },
        ]);

        expect(map.get('naruto')).toBe('https://example.com/ref-2.png');
    });
});
