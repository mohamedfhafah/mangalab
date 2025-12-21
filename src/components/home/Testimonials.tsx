'use client';

import { motion } from 'framer-motion';
import { Star, Quote } from 'lucide-react';

const testimonials = [
    {
        name: 'Alex Chen',
        role: 'Manga Collector',
        avatar: '👨‍💻',
        rating: 5,
        text: "MangaLab has completely changed how I read manga. The colorization is so natural it looks like official releases. I've processed over 500 pages and the quality is consistent every time.",
        highlight: 'colorization is so natural'
    },
    {
        name: 'Sarah Tanaka',
        role: 'Digital Artist',
        avatar: '👩‍🎨',
        rating: 5,
        text: "As an artist, I was skeptical at first. But the AI actually understands lighting and skin tones perfectly. It's become an essential tool in my workflow for reference coloring.",
        highlight: 'understands lighting and skin tones'
    },
    {
        name: 'Marcus Rodriguez',
        role: 'Scanlation Team Lead',
        avatar: '🧑‍💼',
        rating: 5,
        text: "We used to spend hours coloring pages manually. Now our team processes entire chapters in minutes. The translation feature is a game-changer for our international readers.",
        highlight: 'entire chapters in minutes'
    },
    {
        name: 'Yuki Nakamura',
        role: 'Manga Blogger',
        avatar: '📚',
        rating: 5,
        text: "The 4K upscaling is incredible. I can finally print my favorite colored pages as posters. The quality is unmatched by any other tool I've tried.",
        highlight: '4K upscaling is incredible'
    }
];

export function Testimonials() {
    return (
        <section className="py-32 relative overflow-hidden bg-muted/30">
            {/* Background pattern */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,hsl(var(--primary)/0.03)_0%,transparent_50%)]" />

            <div className="container px-4 md:px-6 mx-auto max-w-7xl relative">
                <div className="text-center mb-16">
                    <motion.span
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="inline-block px-4 py-1.5 rounded-full bg-accent/10 text-accent text-sm font-medium mb-6"
                    >
                        Testimonials
                    </motion.span>
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.1 }}
                        className="text-4xl md:text-5xl font-bold mb-6"
                    >
                        Loved by{' '}
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent to-primary">
                            Manga Fans
                        </span>
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-xl text-muted-foreground max-w-2xl mx-auto"
                    >
                        Join thousands of happy users transforming their manga experience
                    </motion.p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {testimonials.map((testimonial, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 30 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: i * 0.1 }}
                            className="relative p-8 rounded-3xl bg-card border border-border/50 hover:border-primary/30 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl group"
                        >
                            {/* Quote icon */}
                            <Quote className="absolute top-6 right-6 w-10 h-10 text-primary/10 group-hover:text-primary/20 transition-colors" />

                            {/* Rating */}
                            <div className="flex gap-1 mb-4">
                                {Array.from({ length: testimonial.rating }).map((_, j) => (
                                    <Star key={j} size={18} className="text-yellow-500 fill-yellow-500" />
                                ))}
                            </div>

                            {/* Testimonial text */}
                            <p className="text-foreground leading-relaxed mb-6">
                                "{testimonial.text.split(testimonial.highlight).map((part, idx, arr) => (
                                    <span key={idx}>
                                        {part}
                                        {idx < arr.length - 1 && (
                                            <span className="text-primary font-semibold">{testimonial.highlight}</span>
                                        )}
                                    </span>
                                ))}"
                            </p>

                            {/* Author */}
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center text-2xl">
                                    {testimonial.avatar}
                                </div>
                                <div>
                                    <h4 className="font-bold text-foreground">{testimonial.name}</h4>
                                    <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
