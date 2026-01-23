'use client';

import { motion } from 'framer-motion';
import { Palette, Globe, Layers, Maximize2, Download } from 'lucide-react';
import { cn } from '@/lib/utils';

import { useTranslations } from 'next-intl';

export function Features() {
    const t = useTranslations('home.features');

    const features = [
        {
            icon: <Palette size={32} className="text-violet-500" />,
            title: t("smartColor"),
            desc: t("smartColorDesc"),
            className: "md:col-span-2 lg:col-span-2 bg-gradient-to-br from-background via-background to-violet-500/5 hover:border-violet-500/50"
        },
        {
            icon: <Globe size={32} className="text-cyan-500" />,
            title: t("translation"),
            desc: t("translationDesc"),
            className: "md:col-span-1 bg-gradient-to-br from-background via-background to-cyan-500/5 hover:border-cyan-500/50"
        },
        {
            icon: <Maximize2 size={32} className="text-pink-500" />,
            title: t("upscaling"),
            desc: t("upscalingDesc"),
            className: "md:col-span-1 bg-gradient-to-br from-background via-background to-pink-500/5 hover:border-pink-500/50"
        },
        {
            icon: <Layers size={32} className="text-emerald-500" />,
            title: t("layers"),
            desc: t("layersDesc"),
            className: "md:col-span-1 bg-gradient-to-br from-background via-background to-emerald-500/5 hover:border-emerald-500/50"
        },
        {
            icon: <Download size={32} className="text-amber-500" />,
            title: t("batch"),
            desc: t("batchDesc"),
            className: "md:col-span-1 lg:col-span-1 bg-gradient-to-br from-background via-background to-amber-500/5 hover:border-amber-500/50"
        }
    ];

    return (
        <section className="py-32 relative" id="features">
            <div className="container px-4 md:px-6 mx-auto max-w-7xl">
                <div className="text-center mb-20">
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-4xl md:text-5xl font-bold mb-6"
                    >
                        {t.rich('title', {
                            br: () => <br />
                        })}
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-500 to-cyan-400">
                            {t('subtitle')}
                        </span>
                    </motion.h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {features.map((feature, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: i * 0.1 }}
                            whileHover={{ y: -5 }}
                            className={cn(
                                "group relative p-8 md:p-10 rounded-3xl border border-border/50 backdrop-blur-sm transition-all duration-300 shadow-sm hover:shadow-xl",
                                feature.className
                            )}
                        >
                            <div className="w-16 h-16 rounded-2xl bg-muted/30 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                                {feature.icon}
                            </div>
                            <h3 className="text-xl font-bold mb-3 text-foreground">{feature.title}</h3>
                            <p className="text-muted-foreground leading-relaxed">{feature.desc}</p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}

