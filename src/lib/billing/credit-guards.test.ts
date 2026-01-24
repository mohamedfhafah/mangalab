import { describe, it, expect } from 'vitest';
import {
    canApplyCreditDelta,
    parseCreditsAmount,
    parsePositiveCreditsAmount,
} from './credit-guards';

describe('credit-guards', () => {
    describe('parseCreditsAmount', () => {
        it('accepts numeric strings and numbers', () => {
            expect(parseCreditsAmount('10')).toEqual({ ok: true, value: 10 });
            expect(parseCreditsAmount(5)).toEqual({ ok: true, value: 5 });
            expect(parseCreditsAmount(-3)).toEqual({ ok: true, value: -3 });
        });

        it('rejects missing or invalid values', () => {
            expect(parseCreditsAmount(undefined).ok).toBe(false);
            expect(parseCreditsAmount(null).ok).toBe(false);
            expect(parseCreditsAmount('abc').ok).toBe(false);
        });
    });

    describe('parsePositiveCreditsAmount', () => {
        it('accepts positive credits only', () => {
            expect(parsePositiveCreditsAmount('1')).toEqual({ ok: true, value: 1 });
            expect(parsePositiveCreditsAmount(25)).toEqual({ ok: true, value: 25 });
        });

        it('rejects zero and negative credits', () => {
            expect(parsePositiveCreditsAmount(0).ok).toBe(false);
            expect(parsePositiveCreditsAmount(-1).ok).toBe(false);
        });
    });

    describe('canApplyCreditDelta', () => {
        it('allows deltas that keep balance non-negative', () => {
            expect(canApplyCreditDelta(10, -5)).toEqual({ ok: true, next: 5 });
            expect(canApplyCreditDelta(0, 0)).toEqual({ ok: true, next: 0 });
        });

        it('rejects deltas that would go negative', () => {
            expect(canApplyCreditDelta(3, -4)).toEqual({ ok: false, next: -1 });
        });
    });
});
