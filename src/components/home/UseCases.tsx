'use client';

import { motion } from 'framer-motion';
import { BookOpen, Languages, PenTool } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { SectionHeading } from './SectionHeading';

const icons = [PenTool, Languages, BookOpen];

type UseCase = {
    tag: string;
    title: string;
    desc: string;
    bullets: string[];
};

export function UseCases() {
    const t = useTranslations('home.useCases');
    const cases = t.raw('cards') as UseCase[];

    return (
        <section className="py-28 relative" id="use-cases">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.08),transparent_55%)]" />
            <div className="container px-4 md:px-6 mx-auto max-w-7xl relative">
                <SectionHeading
                    eyebrow={t('badge')}
                    title={t('title')}
                    subtitle={t('subtitle')}
                />

                <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {cases.map((item, index) => {
                        const Icon = icons[index % icons.length];
                        return (
                            <motion.div
                                key={item.title}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ delay: index * 0.1 }}
                                className={cn(
                                    'group relative overflow-hidden rounded-3xl border border-border/60 bg-card/70 p-8 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl'
                                )}
                            >
                                <div className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 bg-gradient-to-br from-primary/10 via-transparent to-transparent" />
                                <div className="relative space-y-6">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                                            {item.tag}
                                        </span>
                                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border/60 bg-background/80 text-primary">
                                            <Icon size={22} />
                                        </div>
                                    </div>
                                    <div>
                                        <h3 className="text-2xl font-bold text-foreground mb-3">
                                            {item.title}
                                        </h3>
                                        <p className="text-muted-foreground leading-relaxed">
                                            {item.desc}
                                        </p>
                                    </div>
                                    <ul className="space-y-2 text-sm text-muted-foreground">
                                        {item.bullets.map((bullet) => (
                                            <li key={bullet} className="flex items-start gap-2">
                                                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary/70" />
                                                <span>{bullet}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
