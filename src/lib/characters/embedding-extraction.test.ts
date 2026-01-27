import { describe, expect, it } from 'vitest';
import { extractEmbeddingFromBase64, extractColorEmbeddingFromBase64 } from './embedding-extraction';

const ONE_PX_PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6XbOn8AAAAASUVORK5CYII=';

describe('extractEmbeddingFromBase64', () => {
    it('returns a normalized embedding vector', async () => {
        const values = await extractEmbeddingFromBase64(ONE_PX_PNG, 8);
        expect(values).toHaveLength(64);
        expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
    });
});

describe('extractColorEmbeddingFromBase64', () => {
    it('returns a normalized color embedding vector', async () => {
        const values = await extractColorEmbeddingFromBase64(ONE_PX_PNG, 12);
        expect(values).toHaveLength(12 * 12 * 3);
        expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
    });
});
