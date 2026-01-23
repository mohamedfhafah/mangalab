'use client';

import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Sparkles, Wand2, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export function Showcase() {
    const t = useTranslations('home.showcase');

    const examples = [
        {
            title: "Berserk - Chapter 364",
            description: "Deep emotional scenes brought to life with rich, moody palettes.",
            original: "https://images.unsplash.com/photo-1578632738980-4331cf357f41?q=80&w=800",
            colored: "https://images.unsplash.com/photo-1541462608141-ad603a1f1f1d?q=80&w=800",
            style: "Cinematic Dark"
        },
        {
            title: "Vagabond - Chapter 12",
            description: "Preserving every brushstroke of Inoue's masterpiece.",
            original: "https://images.unsplash.com/photo-1621478374422-35206faeddfb?q=80&w=800",
            colored: "https://images.unsplash.com/photo-1541462608141-897f1f6d0f1a?q=80&w=800",
            style: "Painterly Realism"
        },
        {
            title: "Demon Slayer - Chapter 1",
            description: "Vibrant colors that match the intensity of the breath styles.",
            original: "https://images.unsplash.com/photo-1618336753974-aae8e04506aa?q=80&w=800",
            colored: "https://images.unsplash.com/photo-1614728263952-84ea206f9c45?q=80&w=800",
            style: "Anime Style"
        }
    ];

    const [activeIndex, setActiveIndex] = useState(0);

    return (
        <section className="py-32 bg-background relative overflow-hidden" id="showcase">
            <div className="container px-4 md:px-6 mx-auto max-w-7xl">
                <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-8">
                    <div className="max-w-2xl">
                        <motion.span
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6"
                        >
                            {t('badge')}
                        </motion.span>
                        <motion.h2
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.1 }}
                            className="text-4xl md:text-5xl font-bold mb-6"
                        >
                            {t('title1')} <br />
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-cyan-400">
                                {t('title2')}
                            </span>
                        </motion.h2>
                        <motion.p
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.2 }}
                            className="text-xl text-muted-foreground"
                        >
                            {t('subtitle')}
                        </motion.p>
                    </div>

                    <div className="flex gap-2">
                        {examples.map((_, i) => (
                            <button
                                key={i}
                                onClick={() => setActiveIndex(i)}
                                className={cn(
                                    "w-12 h-1.5 rounded-full transition-all duration-300",
                                    activeIndex === i ? "bg-primary w-20" : "bg-muted-foreground/20 hover:bg-primary/40"
                                )}
                            />
                        ))}
                    </div>
                </div>

                <div className="relative">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={activeIndex}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            transition={{ duration: 0.5, ease: "circOut" }}
                            className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-12 items-center"
                        >
                            {/* Comparison Slider */}
                            <div className="relative aspect-[16/10] rounded-[2rem] overflow-hidden border border-border/50 shadow-2xl group cursor-ew-resize">
                                <Image
                                    src={examples[activeIndex].colored}
                                    alt={t('colored')}
                                    fill
                                    className="object-cover"
                                    priority
                                    sizes="(max-width: 1024px) 100vw, 60vw"
                                    unoptimized
                                />

                                {/* Before overlay (controlled by hover) */}
                                <div className="absolute inset-0 z-10 transition-opacity duration-500 opacity-0 group-hover:opacity-100 pointer-events-none">
                                    <Image
                                        src={examples[activeIndex].original}
                                        alt={t('original')}
                                        fill
                                        className="object-cover grayscale"
                                        sizes="(max-width: 1024px) 100vw, 60vw"
                                        unoptimized
                                    />
                                    <div className="absolute inset-0 bg-black/20 backdrop-blur-[2px]" />
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <div className="bg-background/80 backdrop-blur-md px-6 py-3 rounded-full border border-border shadow-xl">
                                            <span className="text-lg font-bold text-foreground">{t('original')}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Labels */}
                                <div className="absolute bottom-6 left-6 z-20 flex gap-3 group-hover:opacity-0 transition-opacity">
                                    <span className="bg-primary/90 backdrop-blur-md text-white px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
                                        {t('colored')}
                                    </span>
                                    <span className="bg-black/60 backdrop-blur-md text-white px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
                                        {examples[activeIndex].style}
                                    </span>
                                </div>

                                <div className="absolute inset-x-0 bottom-0 py-4 text-center text-white/60 text-xs font-medium bg-gradient-to-t from-black/60 to-transparent group-hover:opacity-0 transition-opacity">
                                    {t('hover')}
                                </div>
                            </div>

                            {/* Info */}
                            <div className="space-y-8">
                                <div>
                                    <h3 className="text-3xl font-bold mb-4">{examples[activeIndex].title}</h3>
                                    <p className="text-lg text-muted-foreground leading-relaxed">
                                        {examples[activeIndex].description}
                                    </p>
                                </div>

                                <div className="space-y-6">
                                    <div className="flex items-center gap-4 group">
                                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shrink-0 transition-colors group-hover:bg-primary group-hover:text-white">
                                            <Wand2 size={24} />
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold uppercase tracking-wider text-muted-foreground/60">{t('colored')}</p>
                                            <p className="font-medium">Instant AI Colorization</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4 group">
                                        <div className="w-12 h-12 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-500 border border-cyan-500/20 shrink-0 transition-colors group-hover:bg-cyan-500 group-hover:text-white">
                                            <Sparkles size={24} />
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold uppercase tracking-wider text-muted-foreground/60">Quality</p>
                                            <p className="font-medium">4K High-Definition Output</p>
                                        </div>
                                    </div>
                                </div>

                                <Link href="/register">
                                    <Button variant="cosmic" size="xl" className="w-full">
                                        Try it Myself
                                        <ArrowRight size={18} className="ml-2" />
                                    </Button>
                                </Link>
                            </div>
                        </motion.div>
                    </AnimatePresence>
                </div>
            </div>
        </section>
    );
}
