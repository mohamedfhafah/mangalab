'use client';

import { motion } from 'framer-motion';
import Image from 'next/image';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';

const showcaseItems = [
    {
        before: '/images/showcase/manga-before.png',
        after: '/images/showcase/manga-after.jpg',
        title: 'Demon Slayer',
        style: 'Vibrant Anime'
    },
    {
        before: '/images/showcase/manga-before.png',
        after: '/images/showcase/manga-after.jpg',
        title: 'One Piece',
        style: 'Classic Manga'
    },
    {
        before: '/images/showcase/manga-before.png',
        after: '/images/showcase/manga-after.jpg',
        title: 'Jujutsu Kaisen',
        style: 'Dark Fantasy'
    },
    {
        before: '/images/showcase/manga-before.png',
        after: '/images/showcase/manga-after.jpg',
        title: 'My Hero Academia',
        style: 'Superhero'
    }
];

export function Showcase() {
    const [activeIndex, setActiveIndex] = useState(0);
    const [isHovering, setIsHovering] = useState(false);

    const nextSlide = () => setActiveIndex((prev) => (prev + 1) % showcaseItems.length);
    const prevSlide = () => setActiveIndex((prev) => (prev - 1 + showcaseItems.length) % showcaseItems.length);

    return (
        <section className="py-32 relative overflow-hidden" id="showcase">
            <div className="container px-4 md:px-6 mx-auto max-w-7xl">
                <div className="text-center mb-16">
                    <motion.span
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="inline-block px-4 py-1.5 rounded-full bg-secondary/10 text-secondary text-sm font-medium mb-6"
                    >
                        <Sparkles size={14} className="inline mr-1" />
                        Showcase
                    </motion.span>
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.1 }}
                        className="text-4xl md:text-5xl font-bold mb-6"
                    >
                        Before & After{' '}
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-secondary to-primary">
                            Transformations
                        </span>
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-xl text-muted-foreground max-w-2xl mx-auto"
                    >
                        See the magic in action. Hover to reveal the original.
                    </motion.p>
                </div>

                {/* Main Showcase Card */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className="relative max-w-4xl mx-auto"
                >
                    <div
                        className="relative aspect-[4/3] rounded-3xl overflow-hidden bg-card border border-border shadow-2xl cursor-pointer group"
                        onMouseEnter={() => setIsHovering(true)}
                        onMouseLeave={() => setIsHovering(false)}
                    >
                        {/* After image (colored) */}
                        <Image
                            src={showcaseItems[activeIndex].after}
                            alt={`${showcaseItems[activeIndex].title} - Colored`}
                            fill
                            className="object-cover transition-opacity duration-500"
                            style={{ opacity: isHovering ? 0 : 1 }}
                        />

                        {/* Before image (B&W) */}
                        <Image
                            src={showcaseItems[activeIndex].before}
                            alt={`${showcaseItems[activeIndex].title} - Original`}
                            fill
                            className="object-cover transition-opacity duration-500"
                            style={{ opacity: isHovering ? 1 : 0 }}
                        />

                        {/* Overlay info */}
                        <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/80 to-transparent">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-white text-2xl font-bold">{showcaseItems[activeIndex].title}</h3>
                                    <p className="text-white/70">{showcaseItems[activeIndex].style}</p>
                                </div>
                                <div className={cn(
                                    "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300",
                                    isHovering ? "bg-white/20 text-white" : "bg-primary text-white"
                                )}>
                                    {isHovering ? 'Original B&W' : 'AI Colored'}
                                </div>
                            </div>
                        </div>

                        {/* Hover instruction */}
                        <div className={cn(
                            "absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-black/60 rounded-full text-white text-sm transition-opacity duration-300",
                            isHovering ? "opacity-0" : "opacity-100"
                        )}>
                            👆 Hover to see original
                        </div>
                    </div>

                    {/* Navigation arrows */}
                    <button
                        onClick={prevSlide}
                        className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-background/80 border border-border flex items-center justify-center hover:bg-primary hover:text-white transition-colors shadow-lg"
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <button
                        onClick={nextSlide}
                        className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-background/80 border border-border flex items-center justify-center hover:bg-primary hover:text-white transition-colors shadow-lg"
                    >
                        <ChevronRight size={24} />
                    </button>
                </motion.div>

                {/* Thumbnail navigation */}
                <div className="flex justify-center gap-4 mt-8">
                    {showcaseItems.map((item, i) => (
                        <button
                            key={i}
                            onClick={() => setActiveIndex(i)}
                            className={cn(
                                "w-20 h-20 rounded-xl overflow-hidden border-2 transition-all duration-300 relative",
                                activeIndex === i ? "border-primary scale-110 shadow-lg" : "border-border opacity-60 hover:opacity-100"
                            )}
                        >
                            <Image
                                src={item.after}
                                alt={item.title}
                                fill
                                className="object-cover"
                            />
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
}
