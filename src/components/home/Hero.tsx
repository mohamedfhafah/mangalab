'use client';

import Link from 'next/link';
import { motion, Variants, AnimatePresence } from 'framer-motion';
import { ArrowRight, Sparkles, Zap, Star, Palette, Languages, Play } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ComparisonSlider } from './ComparisonSlider';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';

import { useTranslations } from 'next-intl';

const variants: Variants = {
    hidden: { opacity: 0, y: 30 },
    visible: (i: number) => ({
        opacity: 1,
        y: 0,
        transition: {
            delay: i * 0.12,
            duration: 0.8,
            ease: [0.2, 0.65, 0.3, 0.9],
        },
    }),
};

// Animated counter hook
function useCounter(target: number, duration: number = 2000) {
    const [count, setCount] = useState(0);

    useEffect(() => {
        const startTime = Date.now();
        const animate = () => {
            const now = Date.now();
            const progress = Math.min((now - startTime) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3); // ease out cubic
            setCount(Math.floor(target * eased));
            if (progress < 1) requestAnimationFrame(animate);
        };
        const timeout = setTimeout(animate, 500);
        return () => clearTimeout(timeout);
    }, [target, duration]);

    return count;
}

export function Hero() {
    const t = useTranslations('home.hero');
    const { data: session } = useSession();
    const ctaHref = session ? '/projects/new' : '/register';
    const pagesCount = useCounter(10000, 2500);
    const [activeWord, setActiveWord] = useState(0);
    const words = t.raw('words') as string[];

    // Rotate through words
    useEffect(() => {
        const interval = setInterval(() => {
            setActiveWord(prev => (prev + 1) % words.length);
        }, 3000);
        return () => clearInterval(interval);
    }, [words.length]);

    return (
        <section className="relative min-h-[calc(100vh-80px)] flex items-center pt-20 pb-8 overflow-hidden">
            {/* Enhanced Ambient Background */}
            <div className="absolute inset-0 -z-30">
                {/* Primary glow */}
                <div className="absolute top-[10%] left-[20%] w-[600px] h-[600px] bg-primary/30 rounded-full blur-[150px] animate-pulse" />
                {/* Secondary glow */}
                <div className="absolute bottom-[20%] right-[10%] w-[500px] h-[500px] bg-cyan-500/20 rounded-full blur-[150px] animate-pulse" style={{ animationDelay: '1s' }} />
                {/* Accent glow */}
                <div className="absolute top-[50%] left-[50%] w-[400px] h-[400px] bg-pink-500/15 rounded-full blur-[150px] animate-pulse" style={{ animationDelay: '2s' }} />
            </div>

            {/* Animated grid */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--foreground)/0.03)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--foreground)/0.03)_1px,transparent_1px)] bg-[size:80px_80px] -z-20 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />

            {/* Floating particles - Using deterministic positions to avoid hydration mismatch */}
            <div className="absolute inset-0 -z-10 overflow-hidden">
                {[...Array(20)].map((_, i) => {
                    // Deterministic "random" values based on index to avoid hydration mismatch
                    const seed1 = ((i * 7 + 13) % 100);
                    const seed2 = ((i * 11 + 23) % 100);
                    const seed3 = ((i * 3 + 7) % 5);
                    const seed4 = ((i * 5 + 11) % 4);

                    return (
                        <motion.div
                            key={i}
                            className="absolute w-1 h-1 bg-primary/40 rounded-full"
                            style={{
                                left: `${seed1}%`,
                                top: `${seed2}%`,
                            }}
                            animate={{
                                y: [0, -30, 0],
                                opacity: [0.2, 0.8, 0.2],
                                scale: [1, 1.5, 1],
                            }}
                            transition={{
                                duration: 3 + seed3 * 0.4,
                                repeat: Infinity,
                                delay: seed4 * 0.5,
                            }}
                        />
                    );
                })}
            </div>

            <div className="container grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center px-4 md:px-6 mx-auto max-w-7xl">
                <div className="max-w-xl">
                    {/* Badge */}
                    <motion.div
                        custom={0}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 rounded-full text-primary text-sm font-medium mb-6 backdrop-blur-sm"
                    >
                        <Sparkles size={14} className="animate-pulse" />
                        <span>{t('badge')}</span>
                        <span className="px-2 py-0.5 bg-primary/20 rounded-full text-xs font-bold">{t('badgeNew')}</span>
                    </motion.div>

                    <motion.h1
                        custom={1}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="text-5xl md:text-6xl lg:text-7xl font-bold leading-[1.05] mb-6 tracking-tight"
                    >
                        {t('title1')}{' '}
                        <br className="hidden sm:block" />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-cyan-400 to-pink-500 animate-gradient-x bg-[length:200%_auto]">
                            {t('title2')}{' '}
                        </span>
                        <br className="hidden sm:block" />
                        {/* Animated rotating word */}
                        <span className="relative inline-block min-w-[200px]">
                            <AnimatePresence mode="wait">
                                <motion.span
                                    key={activeWord}
                                    initial={{ y: 40, opacity: 0, rotateX: -90 }}
                                    animate={{ y: 0, opacity: 1, rotateX: 0 }}
                                    exit={{ y: -40, opacity: 0, rotateX: 90 }}
                                    transition={{ duration: 0.5, ease: 'easeOut' }}
                                    className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-primary to-pink-500"
                                >
                                    {words[activeWord]}.
                                </motion.span>
                            </AnimatePresence>
                        </span>
                    </motion.h1>

                    <motion.p
                        custom={2}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="text-lg md:text-xl text-muted-foreground leading-relaxed mb-10 max-w-lg"
                    >
                        {t.rich('description', {
                            vibrant: (chunks) => <span className="text-foreground font-medium">{chunks}</span>
                        })}
                    </motion.p>

                    <motion.div
                        custom={3}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="flex flex-wrap gap-4 mb-10"
                    >
                        <Link href={ctaHref}>
                            <Button variant="cosmic" size="xl" className="group shadow-2xl shadow-primary/30">
                                <Play size={16} className="mr-2" fill="currentColor" />
                                {session ? t('ctaCreate') : t('ctaStart')}
                                <ArrowRight size={18} className="ml-2 transition-transform group-hover:translate-x-1" />
                            </Button>
                        </Link>
                        <Link href="#showcase">
                            <Button variant="manga" size="xl" className="backdrop-blur-sm">
                                <Star size={16} className="mr-2" />
                                {t('ctaExamples')}
                            </Button>
                        </Link>
                    </motion.div>

                    {/* Enhanced Stats */}
                    <motion.div
                        custom={4}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="flex items-center gap-6 md:gap-10 pt-8 border-t border-border/50"
                    >
                        <div className="flex flex-col">
                            <div className="flex items-baseline gap-1">
                                <strong className="font-heading text-3xl md:text-4xl text-foreground tabular-nums">
                                    {pagesCount.toLocaleString()}
                                </strong>
                                <span className="text-primary text-xl font-bold">+</span>
                            </div>
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{t('statsPages')}</span>
                        </div>
                        <div className="w-px h-12 bg-gradient-to-b from-transparent via-border to-transparent" />
                        <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                                <strong className="font-heading text-3xl md:text-4xl text-foreground">4.9</strong>
                                <span className="text-amber-500 text-xl">/5</span>
                                <div className="flex gap-0.5 ml-1">
                                    {[...Array(5)].map((_, i) => (
                                        <Star key={i} size={14} className="text-amber-500 fill-amber-500" />
                                    ))}
                                </div>
                            </div>
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{t('statsRating')}</span>
                        </div>
                        <div className="hidden sm:block w-px h-12 bg-gradient-to-b from-transparent via-border to-transparent" />
                        <div className="hidden sm:flex flex-col">
                            <strong className="font-heading text-3xl md:text-4xl text-foreground">50+</strong>
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{t('statsLanguages')}</span>
                        </div>
                    </motion.div>
                </div>

                {/* Enhanced Visual Section */}
                <div className="relative perspective-[1200px] flex justify-center lg:justify-end mt-8 lg:mt-0">
                    {/* Main comparison slider */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ duration: 1, delay: 0.3, ease: 'easeOut' }}
                        className="relative w-full max-w-[340px] lg:max-w-[400px] aspect-[2/3] rounded-2xl shadow-2xl bg-card border border-border/50 overflow-hidden"
                    >
                        {/* Glow ring */}
                        <div className="absolute -inset-4 bg-gradient-to-r from-primary/40 via-cyan-500/30 to-pink-500/40 rounded-3xl opacity-50 blur-3xl -z-10" />

                        <ComparisonSlider
                            beforeImage="/images/showcase/manga-before.png"
                            afterImage="/images/showcase/manga-after.jpg"
                            alt="Demon Slayer Manga Panel"
                            className="h-full w-full rounded-2xl"
                        />

                        {/* Feature badges row - Bottom */}
                        <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center z-30">
                            <motion.div
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 1 }}
                                className="flex items-center gap-1 px-2.5 py-1 bg-pink-500/90 rounded-full text-white text-[10px] font-semibold shadow-lg"
                            >
                                <Palette size={10} />
                                <span>Colorize</span>
                            </motion.div>

                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 1.2 }}
                                className="flex items-center gap-1 px-2.5 py-1 bg-cyan-500/90 rounded-full text-white text-[10px] font-semibold shadow-lg"
                            >
                                <Languages size={10} />
                                <span>Translate</span>
                            </motion.div>

                            <motion.div
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 1.4 }}
                                className="flex items-center gap-1 px-2.5 py-1 bg-amber-500/90 rounded-full text-white text-[10px] font-semibold shadow-lg"
                            >
                                <Zap size={10} />
                                <span>4K</span>
                            </motion.div>
                        </div>
                    </motion.div>
                </div>
            </div>

            {/* Scroll indicator */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.5 }}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 z-20"
            >
                <motion.div
                    animate={{ y: [0, 4, 0] }}
                    transition={{ duration: 1.2, repeat: Infinity }}
                    className="w-4 h-6 border border-muted-foreground/30 rounded-full flex justify-center pt-1"
                >
                    <div className="w-0.5 h-1 bg-muted-foreground/50 rounded-full" />
                </motion.div>
            </motion.div>
        </section>
    );
}
