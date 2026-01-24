'use client';

import { motion } from 'framer-motion';
import { Palette, Globe, Layers, Maximize2, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SectionHeading } from './SectionHeading';

import { useTranslations } from 'next-intl';

export function Features() {
    const t = useTranslations('home.features');

    const features = [
        {
            icon: Palette,
            tone: "text-violet-500",
            title: t('smartColor'),
            desc: t('smartColorDesc'),
            span: "lg:col-span-2",
            glow: "from-violet-500/20 via-transparent to-transparent",
        },
        {
            icon: Globe,
            tone: "text-cyan-500",
            title: t('translation'),
            desc: t('translationDesc'),
            span: "lg:col-span-1",
            glow: "from-cyan-500/20 via-transparent to-transparent",
        },
        {
            icon: Maximize2,
            tone: "text-pink-500",
            title: t('upscaling'),
            desc: t('upscalingDesc'),
            span: "lg:col-span-1",
            glow: "from-pink-500/20 via-transparent to-transparent",
        },
        {
            icon: Layers,
            tone: "text-emerald-500",
            title: t('layers'),
            desc: t('layersDesc'),
            span: "lg:col-span-1",
            glow: "from-emerald-500/20 via-transparent to-transparent",
        },
        {
            icon: Download,
            tone: "text-amber-500",
            title: t('batch'),
            desc: t('batchDesc'),
            span: "lg:col-span-1",
            glow: "from-amber-500/20 via-transparent to-transparent",
        },
    ];

    return (
        <section className="py-32 relative" id="features">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.08),transparent_60%)]" />
            <div className="container px-4 md:px-6 mx-auto max-w-7xl relative">
                <SectionHeading
                    eyebrow={t('badge')}
                    title={(
                        <>
                            {t.rich('title', { br: () => <br /> })}
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-500 to-cyan-400">
                                {t('subtitle')}
                            </span>
                        </>
                    )}
                />

                <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {features.map((feature, i) => {
                        const Icon = feature.icon;
                        return (
                            <motion.div
                                key={feature.title}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ delay: i * 0.1 }}
                                className={cn(
                                    "group relative overflow-hidden rounded-3xl border border-border/60 bg-card/70 p-8 md:p-10 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl",
                                    feature.span
                                )}
                            >
                                <div className={cn("absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-br", feature.glow)} />
                                <div className="relative">
                                    <div className="w-16 h-16 rounded-2xl bg-background/70 border border-border/60 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform duration-300">
                                        <Icon size={30} className={feature.tone} />
                                    </div>
                                    <h3 className="text-xl font-bold mb-3 text-foreground">{feature.title}</h3>
                                    <p className="text-muted-foreground leading-relaxed">{feature.desc}</p>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
