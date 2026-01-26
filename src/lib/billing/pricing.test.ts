import { describe, it, expect } from 'vitest';
import {
    calculateCost,
    calculateMargin,
    formatPrice,
    getCreditPack,
    getCreditsPerPage,
    getSubscriptionTier,
    getTierPrice,
    getYearlySavings,
    SUBSCRIPTION_TIERS,
} from './pricing';

describe('pricing', () => {
    it('returns credits per page for known resolutions and defaults for unknown', () => {
        expect(getCreditsPerPage('HD')).toBe(1);
        expect(getCreditsPerPage('HD', 'FLASH')).toBe(1);
        expect(getCreditsPerPage('HD', 'PRO')).toBe(2);
        expect(getCreditsPerPage('HD_PRO')).toBe(2);
        expect(getCreditsPerPage('HD_PLUS')).toBe(3);
        expect(getCreditsPerPage('FOUR_K')).toBe(5);
        expect(getCreditsPerPage('UNKNOWN')).toBe(1);
    });

    it('returns tier price for billing period', () => {
        const tier = SUBSCRIPTION_TIERS.PRO;
        expect(getTierPrice(tier, 'monthly')).toBe(tier.monthlyPrice);
        expect(getTierPrice(tier, 'yearly')).toBe(tier.yearlyPrice);
    });

    it('calculates yearly savings and handles free tier', () => {
        expect(getYearlySavings(SUBSCRIPTION_TIERS.FREE)).toBe(0);
        expect(getYearlySavings(SUBSCRIPTION_TIERS.PRO)).toBe(17);
    });

    it('finds subscription tiers and credit packs by id', () => {
        expect(getSubscriptionTier('pro')?.id).toBe('pro');
        expect(getCreditPack('credits_100')?.credits).toBe(100);
    });

    it('calculates cost and margin', () => {
        expect(calculateCost(10, 'HD')).toBeCloseTo(0.45, 2);
        expect(calculateMargin(100, 100)).toBeCloseTo(91.7, 1);
    });

    it('formats prices in USD', () => {
        expect(formatPrice(9.99)).toBe('$9.99');
    });
});
