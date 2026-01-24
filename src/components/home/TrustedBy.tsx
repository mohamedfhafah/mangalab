'use client';

import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';

export function TrustedBy() {
    const t = useTranslations('home.trusted');
    const logos = t.raw('logos') as string[];

    return (
        <section className="py-12 md:py-16 relative">
            <div className="container px-4 md:px-6 mx-auto max-w-7xl">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    className="rounded-3xl border border-border/50 bg-card/60 backdrop-blur-lg px-6 py-8 md:px-10 md:py-10 shadow-[0_20px_60px_rgba(0,0,0,0.08)]"
                >
                    <div className="flex flex-col items-center gap-6 text-center">
                        <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">
                            {t('eyebrow')}
                        </div>
                        <p className="text-xl md:text-2xl font-semibold text-foreground/90">
                            {t('title')}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                            {logos.map((logo) => (
                                <span
                                    key={logo}
                                    className="px-4 py-2 rounded-full border border-border/60 bg-background/70 text-xs md:text-sm font-semibold tracking-[0.2em] uppercase text-muted-foreground"
                                >
                                    {logo}
                                </span>
                            ))}
                        </div>
                        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
                    </div>
                </motion.div>
            </div>
        </section>
    );
}
