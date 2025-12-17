'use client';

import Link from 'next/link';
import { motion, Variants } from 'framer-motion';
import { ArrowRight, Sparkles, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ComparisonSlider } from './ComparisonSlider';

const variants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: (i: number) => ({
        opacity: 1,
        y: 0,
        transition: {
            delay: i * 0.1,
            duration: 0.8,
            ease: [0.2, 0.65, 0.3, 0.9],
        },
    }),
};

export function Hero() {
    return (
        <section className="relative min-h-[90vh] flex items-center pt-[140px] pb-[100px] overflow-hidden">
            {/* Ambient Background */}
            <div className="absolute top-[-20%] left-[-10%] w-[120%] h-[80%] bg-[radial-gradient(circle_at_50%_50%,hsl(var(--primary))_0%,transparent_60%)] opacity-10 blur-[100px] -z-20 animate-[pulse-glow_8s_infinite_alternate] dark:opacity-15" />
            <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--foreground)/0.05)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--foreground)/0.05)_1px,transparent_1px)] bg-[size:60px_60px] opacity-20 -z-10 [mask-image:radial-gradient(circle_at_center,black,transparent_80%)]" />

            <div className="container grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-16 items-center px-4 md:px-6 mx-auto max-w-7xl">
                <div className="max-w-xl">
                    <motion.h1
                        custom={1}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="text-5xl md:text-6xl lg:text-7xl font-bold leading-[1.1] mb-6 tracking-tight"
                    >
                        Relive Your Favorite <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-cyan-400 to-pink-500 animate-gradient-x bg-[length:200%_auto]">
                            Manga in Full Color.
                        </span>
                    </motion.h1>

                    <motion.p
                        custom={2}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="text-lg text-muted-foreground leading-relaxed mb-10 max-w-lg"
                    >
                        Instantly transform black & white chapters into vibrant masterpieces using advanced AI.
                        Translate text seamlessly while preserving the original art style.
                    </motion.p>

                    <motion.div
                        custom={3}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="flex flex-wrap gap-4 mb-12"
                    >
                        <Link href="/register">
                            <Button variant="cosmic" size="xl" className="group">
                                Start for Free
                                <ArrowRight size={18} className="ml-2 transition-transform group-hover:translate-x-1" />
                            </Button>
                        </Link>
                        <Link href="#how-it-works">
                            <Button variant="manga" size="xl">
                                See Examples
                            </Button>
                        </Link>
                    </motion.div>

                    <motion.div
                        custom={4}
                        initial="hidden"
                        animate="visible"
                        variants={variants}
                        className="flex items-center gap-8 pt-8 border-t border-border"
                    >
                        <div className="flex flex-col">
                            <strong className="font-heading text-2xl text-foreground">10K+</strong>
                            <span className="text-sm text-muted-foreground uppercase tracking-wider">Pages Colored</span>
                        </div>
                        <div className="w-px h-10 bg-border" />
                        <div className="flex flex-col">
                            <strong className="font-heading text-2xl text-foreground">4.9/5</strong>
                            <span className="text-sm text-muted-foreground uppercase tracking-wider">User Rating</span>
                        </div>
                    </motion.div>
                </div>

                <div className="relative perspective-[1000px] flex justify-center lg:justify-end">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, rotateY: 15 }}
                        animate={{ opacity: 1, scale: 1, rotateY: -5 }}
                        transition={{ duration: 1, delay: 0.2 }}
                        className="relative w-full max-w-[400px] aspect-[2/3] rounded-3xl shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] transform-style-3d bg-card border border-border"
                    >
                        <ComparisonSlider
                            beforeImage="/images/showcase/manga-before.png"
                            afterImage="/images/showcase/manga-after.jpg"
                            alt="Demon Slayer Manga Panel"
                            className="h-full w-full rounded-3xl"
                        />

                        {/* Floating Card Decoration */}
                        <motion.div
                            animate={{ y: [0, -15, 0] }}
                            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                            className="absolute top-5 -right-5 flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-500 to-fuchsia-500 rounded-xl text-white font-semibold text-sm shadow-[0_10px_20px_rgba(0,0,0,0.2)] z-30 ring-2 ring-white/20"
                        >
                            <Wand2 size={16} className="text-white" />
                            <span>AI Enhanced</span>
                        </motion.div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
