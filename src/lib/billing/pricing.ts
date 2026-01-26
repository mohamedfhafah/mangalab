// MangaLab Pricing Configuration
// Based on AI model costs and target profit margins

export type Resolution = 'HD' | 'HD_PLUS' | 'FOUR_K';

// Cost per credit by resolution (in USD)
export const COST_PER_CREDIT = {
    HD: 0.045,      // Gemini 2.5 Flash Image
    HD_PLUS: 0.151, // Gemini 3 Pro 2K
    FOUR_K: 0.271,  // Gemini 3 Pro 4K
    WEIGHTED_AVG: 0.083, // 70% HD, 25% HD+, 5% 4K
} as const;

// Credits per page by resolution
export const CREDITS_PER_PAGE: Record<string, number> = {
    HD: 1,        // 1 credit per HD page (Gemini Flash 1080p)
    HD_PRO: 2,    // 2 credits per HD Pro page (Gemini Pro 1080p)
    HD_PLUS: 3,   // 3 credits per HD+ page (Gemini Pro 1440p)
    FOUR_K: 5,    // 5 credits per 4K page (Gemini Pro 2160p)
};

// Resolution configuration with details
export const RESOLUTION_CONFIG = {
    HD: {
        name: 'HD',
        label: '1080p',
        credits: 1,
        model: 'flash',
        description: 'Fast processing, good quality',
        premium: false,
    },
    HD_PRO: {
        name: 'HD Pro',
        label: '1080p Pro',
        credits: 2,
        model: 'pro',
        description: 'Best quality at 1080p',
        premium: true,
    },
    HD_PLUS: {
        name: 'HD+',
        label: '1440p',
        credits: 3,
        model: 'pro',
        description: 'High resolution, detailed output',
        premium: true,
    },
    FOUR_K: {
        name: '4K',
        label: '2160p',
        credits: 5,
        model: 'pro',
        description: 'Ultra-high resolution, maximum detail',
        premium: true,
    },
} as const;

// Helper to get credits for a resolution/model combo
export function getCreditsPerPage(resolution: string, aiModel?: string): number {
    const normalized = (resolution === 'HD' && aiModel === 'PRO') ? 'HD_PRO' : resolution;
    if (normalized in CREDITS_PER_PAGE) {
        return CREDITS_PER_PAGE[normalized];
    }
    return 1; // Default to 1 credit
}

// Subscription Tiers
export const SUBSCRIPTION_TIERS = {
    FREE: {
        id: 'free',
        name: 'Free',
        monthlyPrice: 0,
        yearlyPrice: 0,
        credits: 3,
        maxResolution: 'HD' as Resolution,
        priceId: null,
        features: [
            { text: '3 free credits', included: true },
            { text: 'HD Resolution (1080p)', included: true },
            { text: 'All coloring styles', included: true },
            { text: 'Translation (10+ languages)', included: true },
            { text: 'Priority support', included: false },
            { text: '4K Resolution', included: false },
        ],
        margin: null,
    },
    PRO: {
        id: 'pro',
        name: 'Pro',
        monthlyPrice: 9.99,
        yearlyPrice: 99.99, // ~17% off (2 months free)
        credits: 55,
        maxResolution: 'HD_PLUS' as Resolution,
        priceId: 'price_pro_monthly',
        features: [
            { text: '55 credits / month', included: true },
            { text: 'HD+ Resolution (1440p)', included: true },
            { text: 'All coloring styles', included: true },
            { text: 'Translation (10+ languages)', included: true },
            { text: 'No watermark', included: true },
            { text: '4K Resolution', included: false },
        ],
        margin: 0.54,
    },
    PRO_PLUS: {
        id: 'pro_plus',
        name: 'Pro+',
        monthlyPrice: 19.99,
        yearlyPrice: 199.99, // ~17% off (2 months free)
        credits: 150,
        maxResolution: 'FOUR_K' as Resolution,
        priceId: 'price_pro_plus_monthly',
        features: [
            { text: '150 credits / month', included: true },
            { text: '4K Resolution (2160p)', included: true },
            { text: 'Custom style (Prompt)', included: true },
            { text: 'Instant translation', included: true },
            { text: 'VIP Support', included: true },
            { text: 'API Access (Coming Soon)', included: true },
        ],
        margin: 0.38,
    },
} as const;

// Billing period type
export type BillingPeriod = 'monthly' | 'yearly';

// Helper to get price based on billing period
export function getTierPrice(tier: SubscriptionTier, period: BillingPeriod): number {
    return period === 'yearly' ? tier.yearlyPrice : tier.monthlyPrice;
}

// Helper to calculate yearly savings percentage
export function getYearlySavings(tier: SubscriptionTier): number {
    if (tier.monthlyPrice === 0) return 0;
    const yearlyIfMonthly = tier.monthlyPrice * 12;
    const savings = ((yearlyIfMonthly - tier.yearlyPrice) / yearlyIfMonthly) * 100;
    return Math.round(savings);
}

// Credit Packs (One-time purchase)
export const CREDIT_PACKS = [
    {
        id: 'credits_25',
        name: 'Starter',
        credits: 25,
        price: 4.99,
        pricePerCredit: 0.20,
        savings: 0,
        priceId: 'price_credits_25', // Replace with actual Stripe price ID
        popular: false,
    },
    {
        id: 'credits_50',
        name: 'Basic',
        credits: 50,
        price: 8.99,
        pricePerCredit: 0.18,
        savings: 10,
        priceId: 'price_credits_50',
        popular: false,
    },
    {
        id: 'credits_100',
        name: 'Popular',
        credits: 100,
        price: 16.99,
        pricePerCredit: 0.17,
        savings: 15,
        priceId: 'price_credits_100',
        popular: true, // Highlight this one
    },
    {
        id: 'credits_250',
        name: 'Value',
        credits: 250,
        price: 37.99,
        pricePerCredit: 0.15,
        savings: 24,
        priceId: 'price_credits_250',
        popular: false,
    },
    {
        id: 'credits_500',
        name: 'Pro Pack',
        credits: 500,
        price: 64.99,
        pricePerCredit: 0.13,
        savings: 35,
        priceId: 'price_credits_500',
        popular: false,
    },
    {
        id: 'credits_1000',
        name: 'Ultimate',
        credits: 1000,
        price: 109.99,
        pricePerCredit: 0.11,
        savings: 45,
        priceId: 'price_credits_1000',
        popular: false,
    },
] as const;

// Premium feature pricing
export const ULTRA_ANALYSIS_CREDITS = 6;

const DEFAULT_CREDIT_PRICE = (() => {
    const popularPack = CREDIT_PACKS.find(pack => pack.popular);
    if (popularPack) return popularPack.pricePerCredit;
    if (CREDIT_PACKS.length > 0) return CREDIT_PACKS[0].pricePerCredit;
    return 0.17;
})();

export function estimateCreditCost(credits: number): number {
    return credits * DEFAULT_CREDIT_PRICE;
}

// Helper functions
export function getSubscriptionTier(tierId: string) {
    return Object.values(SUBSCRIPTION_TIERS).find(tier => tier.id === tierId);
}

export function getCreditPack(packId: string) {
    return CREDIT_PACKS.find(pack => pack.id === packId);
}

export function calculateCost(credits: number, resolution: Resolution = 'HD'): number {
    return credits * COST_PER_CREDIT[resolution];
}

export function calculateMargin(revenue: number, credits: number): number {
    const cost = credits * COST_PER_CREDIT.WEIGHTED_AVG;
    return ((revenue - cost) / revenue) * 100;
}

export function formatPrice(price: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
    }).format(price);
}

// Type exports
export type SubscriptionTier = typeof SUBSCRIPTION_TIERS[keyof typeof SUBSCRIPTION_TIERS];
export type CreditPack = typeof CREDIT_PACKS[number];
