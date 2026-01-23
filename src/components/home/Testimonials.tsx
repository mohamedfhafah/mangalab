'use client';

import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export function Testimonials() {
    const t = useTranslations('home.testimonials');

    const testimonials = [
        {
            name: "Kenji Sato",
            role: t('kenjiRole'),
            text: t('kenjiText'),
            avatar: "KS",
            color: "bg-violet-500"
        },
        {
            name: "Elena Rodriguez",
            role: t('elenaRole'),
            text: t('elenaText'),
            avatar: "ER",
            color: "bg-cyan-500"
        },
        {
            name: "Marcus Thorne",
            role: t('marcusRole'),
            text: t('marcusText'),
            avatar: "MT",
            color: "bg-pink-500"
        }
    ];

    return (
        <section className="py-32 relative overflow-hidden bg-muted/30" id="testimonials">
            {/* Background pattern */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,hsl(var(--primary)/0.03)_0%,transparent_50%)]" />

            <div className="container px-4 md:px-6 mx-auto max-w-7xl relative">
                <div className="text-center mb-20">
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
                        {t('title')}
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-xl text-muted-foreground max-w-2xl mx-auto"
                    >
                        {t('subtitle')}
                    </motion.p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {testimonials.map((testimonial, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: i * 0.1 }}
                            whileHover={{ y: -10 }}
                            className="p-8 rounded-3xl bg-card border border-border/50 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col h-full"
                        >
                            <div className="flex gap-1 mb-6">
                                {[...Array(5)].map((_, j) => (
                                    <Star key={j} size={16} className="fill-amber-400 text-amber-400" />
                                ))}
                            </div>

                            <p className="text-lg mb-8 flex-grow text-foreground italic leading-relaxed">
                                "{testimonial.text}"
                            </p>

                            <div className="flex items-center gap-4 pt-6 border-t border-border/50">
                                <div className={cn(
                                    "w-12 h-12 rounded-full flex items-center justify-center text-white font-bold",
                                    testimonial.color
                                )}>
                                    {testimonial.avatar}
                                </div>
                                <div className="text-left">
                                    <p className="font-bold text-foreground">{testimonial.name}</p>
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

