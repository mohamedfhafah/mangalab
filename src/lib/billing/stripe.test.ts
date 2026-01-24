import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('stripe', () => {
    const originalKey = process.env.STRIPE_SECRET_KEY;

    beforeEach(() => {
        vi.resetModules();
    });

    afterEach(() => {
        if (originalKey === undefined) {
            delete process.env.STRIPE_SECRET_KEY;
        } else {
            process.env.STRIPE_SECRET_KEY = originalKey;
        }
    });

    it('throws when STRIPE_SECRET_KEY is missing', async () => {
        delete process.env.STRIPE_SECRET_KEY;
        await expect(import('./stripe')).rejects.toThrow('STRIPE_SECRET_KEY is missing');
    });

    it('exports stripe client when STRIPE_SECRET_KEY is set', async () => {
        process.env.STRIPE_SECRET_KEY = 'sk_test_123';
        const stripeModule = await import('./stripe');
        expect(stripeModule.stripe).toBeDefined();
    });
});
