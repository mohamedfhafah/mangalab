'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Check, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { SUBSCRIPTION_TIERS, getTierPrice, formatPrice } from '@/lib/billing/pricing';
import { SectionHeading } from './SectionHeading';

type TierId = 'free' | 'pro' | 'pro_plus';

type TierHighlights = {
    [key in TierId]: string[];
};

const tierOrder = [SUBSCRIPTION_TIERS.FREE, SUBSCRIPTION_TIERS.PRO, SUBSCRIPTION_TIERS.PRO_PLUS];

const tierStyles: Record<TierId, { accent: string; ring: string }> = {
    free: {
        accent: 'from-slate-500/15 via-transparent to-transparent',
        ring: 'hover:border-foreground/20',
    },
    pro: {
        accent: 'from-amber-500/25 via-transparent to-transparent',
        ring: 'border-amber-500/40 shadow-[0_30px_80px_rgba(234,179,8,0.15)]',
    },
    pro_plus: {
        accent: 'from-primary/20 via-transparent to-transparent',
        ring: 'hover:border-primary/40',
    },
};

export function PricingPreview() {
    const tHome = useTranslations('home.pricing');
    const tPricing = useTranslations('pricing');
    const highlights = tHome.raw('tiers') as { free: { highlights: string[] }; pro: { highlights: string[] }; pro_plus: { highlights: string[] } };
    const highlightMap: TierHighlights = {
        free: highlights.free.highlights,
        pro: highlights.pro.highlights,
        pro_plus: highlights.pro_plus.highlights,
    };

    return (
        <section className="py-28 relative" id="pricing-preview">
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/5 to-transparent" />
            <div className="container px-4 md:px-6 mx-auto max-w-7xl relative">
                <SectionHeading
                    eyebrow={tHome('badge')}
                    title={tHome('title')}
                    subtitle={tHome('subtitle')}
                />

                <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {tierOrder.map((tier, index) => {
                        const tierId = tier.id as TierId;
                        const isPopular = tierId === 'pro';
                        const price = getTierPrice(tier, 'monthly');
                        const priceLabel = tier.monthlyPrice === 0 ? tHome('priceFree') : formatPrice(price);
                        const planName = tPricing(`tiers.${tierId}.name`);
                        const planDesc = tPricing(`tiers.${tierId}.desc`);
                        const highlightsList = highlightMap[tierId];
                        const style = tierStyles[tierId];

                        return (
                            <motion.div
                                key={tier.id}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ delay: index * 0.1 }}
                                className={cn(
                                    'relative overflow-hidden rounded-3xl border border-border/60 bg-card/70 p-8 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1',
                                    style.ring
                                )}
                            >
                                <div className={cn('absolute inset-0 opacity-60 bg-gradient-to-br', style.accent)} />
                                <div className="relative space-y-6">
                                    {isPopular && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-black">
                                            <Sparkles size={12} className="fill-current" />
                                            {tHome('popular')}
                                        </span>
                                    )}

                                    <div>
                                        <h3 className="text-2xl font-bold text-foreground">{planName}</h3>
                                        <p className="text-sm text-muted-foreground mt-2">{planDesc}</p>
                                    </div>

                                    <div className="flex items-end gap-2">
                                        <span className="text-4xl font-bold text-foreground">{priceLabel}</span>
                                        {tier.monthlyPrice > 0 && (
                                            <span className="text-sm text-muted-foreground">{tPricing('perMonth')}</span>
                                        )}
                                    </div>

                                    <ul className="space-y-3 text-sm text-muted-foreground">
                                        {highlightsList.map((item) => (
                                            <li key={item} className="flex items-start gap-2">
                                                <Check size={16} className="text-primary mt-0.5" />
                                                <span>{item}</span>
                                            </li>
                                        ))}
                                    </ul>

                                    <Link href="/pricing" className="block">
                                        <Button
                                            variant={isPopular ? 'cosmic' : 'outline'}
                                            size="lg"
                                            className="w-full"
                                        >
                                            {tHome('ctaPrimary')}
                                        </Button>
                                    </Link>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>

                <div className="mt-10 flex flex-col items-center gap-4 text-center">
                    <p className="text-sm text-muted-foreground max-w-2xl">{tHome('note')}</p>
                    <Link href="/register">
                        <Button variant="manga" size="lg">
                            {tHome('ctaSecondary')}
                        </Button>
                    </Link>
                </div>
            </div>
        </section>
    );
}
