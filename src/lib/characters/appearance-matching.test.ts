import { describe, expect, it } from 'vitest';
import { computeMatchConfidence } from './appearance-matching';

describe('computeMatchConfidence', () => {
    it('returns 0 when no signals are provided', () => {
        expect(computeMatchConfidence({})).toBe(0);
    });

    it('uses the single available signal weight', () => {
        const confidence = computeMatchConfidence({ visual: 0.9 }, { visual: 0.7, ocr: 0.2, context: 0.1 });
        expect(confidence).toBeCloseTo(0.9, 5);
    });

    it('returns 0 when all weights are zero', () => {
        const confidence = computeMatchConfidence({ visual: 0.5 }, { visual: 0, ocr: 0, context: 0 });
        expect(confidence).toBe(0);
    });

    it('clamps confidence between 0 and 1', () => {
        const confidence = computeMatchConfidence({ visual: 1.4, context: 1.2 }, { visual: 1, ocr: 0, context: 1 });
        expect(confidence).toBe(1);
    });
});
