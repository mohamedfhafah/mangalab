'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { Check, X, Sparkles, Zap, Crown, HelpCircle, Coins, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SUBSCRIPTION_TIERS, CREDIT_PACKS, BillingPeriod, getTierPrice, getYearlySavings } from '@/lib/billing/pricing';
import { useSession } from 'next-auth/react';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations } from 'next-intl';

const logger = createLogger('pricing');

const tierIcons = {
    free: Sparkles,
    pro: Zap,
    pro_plus: Crown,
};

const tierStyles: Record<string, { color: string; iconBg: string }> = {
    free: {
        color: 'text-zinc-400',
        iconBg: 'bg-muted text-muted-foreground border-border',
    },
    pro: {
        color: 'text-yellow-400',
        iconBg: 'bg-gradient-to-br from-yellow-500/20 to-orange-600/20 text-yellow-500 border-yellow-500/20',
    },
    pro_plus: {
        color: 'text-purple-400',
        iconBg: 'bg-gradient-to-br from-purple-500/20 to-pink-600/20 text-purple-500 border-purple-500/20',
    },
};

export default function PricingPage() {
    const t = useTranslations('pricing');
    const { data: session } = useSession();
    const [loadingId, setLoadingId] = useState<string | null>(null);
    const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly');
    const [switchLoading, setSwitchLoading] = useState(false);
    const [userBillingPeriod, setUserBillingPeriod] = useState<string | null>(null);
    const tiers = Object.values(SUBSCRIPTION_TIERS);

    // Fetch user's current billing period
    useEffect(() => {
        if (session?.user?.id) {
            fetch('/api/user/billing')
                .then(res => res.json())
                .then(data => {
                    if (data.billingPeriod) {
                        setUserBillingPeriod(data.billingPeriod.toLowerCase());
                    }
                })
                .catch(() => { });
        }
    }, [session?.user?.id]);

    const handleSwitchBilling = async (targetPeriod: BillingPeriod) => {
        const confirmMsg = targetPeriod === 'yearly'
            ? 'Switch to yearly billing? You will save 17% with annual billing!'
            : 'Switch to monthly billing?';
        if (!confirm(confirmMsg)) return;

        try {
            setSwitchLoading(true);
            const res = await fetch('/api/billing/switch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetPeriod }),
            });
            const data = await res.json();
            if (res.ok) {
                alert(data.message);
                setUserBillingPeriod(targetPeriod);
            } else {
                alert(data.error || 'Failed to switch billing period');
            }
        } catch {
            alert('Failed to switch billing period');
        } finally {
            setSwitchLoading(false);
        }
    };

    const handleCheckout = async (itemId: string, isSubscription: boolean, period?: BillingPeriod) => {
        if (!session) {
            window.location.href = `/register?redirect=/pricing`;
            return;
        }

        try {
            setLoadingId(itemId);
            const res = await fetch('/api/checkout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    isSubscription
                        ? { planId: itemId, billingPeriod: period || billingPeriod }
                        : { packId: itemId }
                ),
            });

            const data = await res.json();
            if (data.url) {
                window.location.href = data.url;
            } else {
                logger.error('Checkout error', data.error);
                setLoadingId(null);
            }
        } catch (error) {
            logger.error('Checkout failed', error);
            setLoadingId(null);
        }
    };

    return (
        <div className="min-h-screen relative overflow-hidden flex flex-col pt-24 pb-12">
            <div className="container relative z-10 px-4 md:px-6 mx-auto flex-1 flex flex-col">
                {/* Header */}
                <div className="text-center max-w-3xl mx-auto mb-12 space-y-4">
                    <h1 className="text-4xl md:text-6xl font-black font-display tracking-tight text-foreground mb-6">
                        {t('title')}
                        <span className="block bg-gradient-to-r from-violet-500 to-cyan-500 bg-clip-text text-transparent">
                            {t('titleTransparent')}
                        </span>
                    </h1>
                    <p className="text-xl text-muted-foreground">
                        {t('subtitle')}
                    </p>
                </div>

                {/* Billing Period Toggle */}
                <div className="flex justify-center mb-12">
                    <div className="relative bg-card/60 backdrop-blur-sm p-1.5 rounded-2xl border border-border shadow-lg">
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setBillingPeriod('monthly')}
                                className={cn(
                                    "relative px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-300",
                                    billingPeriod === 'monthly'
                                        ? "bg-primary text-primary-foreground shadow-lg"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {t('monthly')}
                            </button>
                            <button
                                onClick={() => setBillingPeriod('yearly')}
                                className={cn(
                                    "relative px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-300",
                                    billingPeriod === 'yearly'
                                        ? "bg-primary text-primary-foreground shadow-lg"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {t('yearly')}
                                <span className="absolute -top-2 -right-2 bg-gradient-to-r from-green-500 to-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg">
                                    {t('saveYearly')}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Subscription Tiers */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-7xl mx-auto w-full mb-20">
                    {tiers.map((tier) => {
                        const Icon = tierIcons[tier.id as keyof typeof tierIcons];
                        const style = tierStyles[tier.id as keyof typeof tierStyles];
                        const price = getTierPrice(tier, billingPeriod);
                        const savings = getYearlySavings(tier);

                        const isPro = tier.id === 'pro';
                        const planRanks: Record<string, number> = { free: 0, pro: 1, pro_plus: 2 };
                        const currentPlanId = (session?.user?.plan as string || 'free').toLowerCase();
                        const currentRank = planRanks[currentPlanId] || 0;
                        const tierRank = planRanks[tier.id] || 0;
                        const isCurrent = currentPlanId === tier.id;
                        const isDowngrade = tierRank < currentRank;

                        // Get translated features
                        const translatedFeatures = t.raw(`tiers.${tier.id}.features`) as string[];

                        return (
                            <div
                                key={tier.id}
                                className={cn(
                                    "relative flex flex-col p-8 rounded-2xl backdrop-blur-xl transition-all duration-300 group hover:-translate-y-2",
                                    isPro ? "bg-card border-yellow-500/30 shadow-[0_0_40px_rgba(234,179,8,0.1)] ring-1 ring-yellow-500/20" : "bg-card/50 border-border hover:border-primary/50",
                                    "border"
                                )}
                            >
                                {isPro && (
                                    <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 md:translate-x-0 md:right-8 bg-gradient-to-r from-yellow-500 to-orange-500 text-black text-xs font-bold px-3 py-1 rounded-full shadow-lg flex items-center gap-1">
                                        <Sparkles size={12} className="fill-current" />
                                        <span>{t('mostPopular')}</span>
                                    </div>
                                )}

                                {billingPeriod === 'yearly' && savings > 0 && (
                                    <div className="absolute top-0 left-8 -translate-y-1/2 bg-gradient-to-r from-green-500 to-emerald-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg">
                                        {t('savePercentage', { count: savings })}
                                    </div>
                                )}

                                <div className="mb-8">
                                    <div className={cn(
                                        "w-14 h-14 rounded-2xl flex items-center justify-center mb-6 border shadow-inner",
                                        style.iconBg
                                    )}>
                                        <Icon size={28} />
                                    </div>
                                    <h2 className="text-2xl font-bold mb-2 text-foreground">{t(`tiers.${tier.id}.name`)}</h2>
                                    <p className="text-muted-foreground text-sm h-10">
                                        {t(`tiers.${tier.id}.desc`)}
                                    </p>
                                </div>

                                <div className="mb-8">
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-4xl font-bold font-display text-foreground">
                                            ${billingPeriod === 'yearly' ? (price / 12).toFixed(2) : price.toFixed(2)}
                                        </span>
                                        <span className="text-muted-foreground">{t('perMonth')}</span>
                                    </div>
                                    {billingPeriod === 'yearly' && price > 0 && (
                                        <div className="mt-1 text-sm text-muted-foreground">
                                            <span className="line-through">${tier.monthlyPrice.toFixed(2)}</span>
                                            <span className="ml-2 text-green-500">{t('billedYearly', { price: price.toFixed(2) })}</span>
                                        </div>
                                    )}
                                </div>

                                <ul className="space-y-4 mb-8 flex-1">
                                    {tier.features.map((feature, index) => {
                                        const featureText = translatedFeatures[index] || feature.text;
                                        return (
                                            <li key={index} className={cn("flex items-start gap-3 text-sm", feature.included ? "text-foreground" : "text-muted-foreground/50")}>
                                                {feature.included ? (
                                                    <div className="mt-0.5 p-0.5 rounded-full bg-green-500/20 text-green-500 flex-shrink-0">
                                                        <Check size={12} strokeWidth={3} />
                                                    </div>
                                                ) : (
                                                    <div className="mt-0.5 p-0.5 rounded-full bg-muted text-muted-foreground flex-shrink-0">
                                                        <X size={12} strokeWidth={3} />
                                                    </div>
                                                )}
                                                {featureText}
                                            </li>
                                        );
                                    })}
                                </ul>

                                <div className="w-full mt-auto">
                                    {tier.id === 'free' ? (
                                        // Free tier - show different states
                                        session ? (
                                            isCurrent ? (
                                                <Button variant="secondary" className="w-full" size="lg" disabled>
                                                    {t('currentPlan')}
                                                </Button>
                                            ) : (
                                                // User is on higher plan, show link to billing to cancel
                                                <Link href="/billing" className="w-full">
                                                    <Button variant="secondary" className="w-full" size="lg">
                                                        {t('manageInBilling')}
                                                    </Button>
                                                </Link>
                                            )
                                        ) : (
                                            <Link href="/register" className="w-full">
                                                <Button variant="secondary" className="w-full" size="lg">
                                                    {t('getStarted')}
                                                </Button>
                                            </Link>
                                        )
                                    ) : !session ? (
                                        // Not logged in - show register
                                        <Link href={`/register?plan=${tier.id}`} className="w-full">
                                            <Button variant={isPro ? 'cosmic' : 'secondary'} className="w-full" size="lg">
                                                {t('choosePlan', { name: t(`tiers.${tier.id}.name`) })}
                                            </Button>
                                        </Link>
                                    ) : isCurrent ? (
                                        // Current plan - show switch option if billing period is different
                                        userBillingPeriod && userBillingPeriod !== billingPeriod ? (
                                            <Button
                                                variant={isPro ? 'cosmic' : 'secondary'}
                                                className="w-full"
                                                size="lg"
                                                onClick={() => handleSwitchBilling(billingPeriod)}
                                                isLoading={switchLoading}
                                            >
                                                {t('switchTo', { period: billingPeriod === 'yearly' ? t('yearly') : t('monthly') })}
                                                {billingPeriod === 'yearly' && t('saveSuffix')}
                                            </Button>
                                        ) : (
                                            <Button variant={isPro ? 'cosmic' : 'secondary'} className="w-full" size="lg" disabled>
                                                {t('currentPlan')}
                                            </Button>
                                        )
                                    ) : isDowngrade ? (
                                        // Lower tier - user already has this included
                                        <Button variant="secondary" className="w-full" size="lg" disabled>
                                            {t('includedInPlan')}
                                        </Button>
                                    ) : (
                                        // Upgrade
                                        <Button
                                            variant={isPro ? 'cosmic' : 'secondary'}
                                            className="w-full"
                                            size="lg"
                                            onClick={() => handleCheckout(tier.id, true, billingPeriod)}
                                            isLoading={loadingId === tier.id}
                                            disabled={loadingId !== null}
                                        >
                                            {t('upgradeTo', { name: t(`tiers.${tier.id}.name`) })}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Credit Packs Section */}
                <div className="max-w-7xl mx-auto w-full mb-20">
                    <div className="text-center mb-12">
                        <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 rounded-full text-primary text-sm font-medium mb-4">
                            <Coins size={16} />
                            {t('creditPacks.titleBadge')}
                        </div>
                        <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
                            {t('creditPacks.title')}
                        </h2>
                        <p className="text-muted-foreground max-w-2xl mx-auto">
                            {t('creditPacks.subtitle')}
                        </p>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                        {CREDIT_PACKS.map((pack) => (
                            <div
                                key={pack.id}
                                className={cn(
                                    "relative p-5 rounded-xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-lg",
                                    pack.popular
                                        ? "bg-gradient-to-b from-primary/10 to-card border-primary/30 ring-1 ring-primary/20"
                                        : "bg-card/60 border-border hover:border-primary/30"
                                )}
                            >
                                {pack.popular && (
                                    <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                        {t('creditPacks.bestValue')}
                                    </div>
                                )}

                                {pack.savings > 0 && (
                                    <div className="absolute -top-2 right-2 flex items-center gap-1 bg-green-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                        <TrendingUp size={10} />
                                        {t('creditPacks.off', { count: pack.savings })}
                                    </div>
                                )}

                                <div className="text-center">
                                    <div className="text-2xl md:text-3xl font-bold text-foreground mb-1">
                                        {pack.credits}
                                    </div>
                                    <div className="text-xs text-muted-foreground uppercase tracking-wider mb-4">
                                        {t('creditPacks.credits')}
                                    </div>

                                    <div className="text-xl font-bold text-foreground mb-1">
                                        ${pack.price.toFixed(2)}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground mb-4">
                                        {t('creditPacks.perCredit', { price: `$${pack.pricePerCredit.toFixed(2)}` })}
                                    </div>

                                    <Button
                                        variant={pack.popular ? "cosmic" : "secondary"}
                                        size="sm"
                                        className="w-full"
                                        onClick={() => handleCheckout(pack.id, false)}
                                        isLoading={loadingId === pack.id}
                                        disabled={loadingId !== null}
                                    >
                                        {t('creditPacks.buy')}
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* FAQ Section */}
                <div className="max-w-4xl mx-auto w-full">
                    <h2 className="text-2xl font-bold text-center mb-10 text-foreground">{t('faq.title')}</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {[1, 2, 3, 4, 5].map((idx) => (
                            <div key={idx} className="p-6 rounded-xl bg-card/40 border border-border hover:bg-card/60 transition-colors backdrop-blur-sm shadow-sm">
                                <h3 className="font-bold mb-2 flex items-center gap-2 text-foreground">
                                    <HelpCircle size={16} className="text-secondary" />
                                    {t(`faq.q${idx}`)}
                                </h3>
                                <p className="text-sm text-muted-foreground leading-relaxed pl-6">{t(`faq.a${idx}`)}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
