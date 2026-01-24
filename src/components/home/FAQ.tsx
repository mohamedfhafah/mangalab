'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SectionHeading } from './SectionHeading';

export function FAQ() {
    const tHome = useTranslations('home.faq');
    const tFaq = useTranslations('pricing.faq');

    const items = [
        { question: tFaq('q1'), answer: tFaq('a1') },
        { question: tFaq('q2'), answer: tFaq('a2') },
        { question: tFaq('q3'), answer: tFaq('a3') },
        { question: tFaq('q4'), answer: tFaq('a4') },
        { question: tFaq('q5'), answer: tFaq('a5') },
    ];

    return (
        <section className="py-28 relative" id="faq">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,hsl(var(--primary)/0.05),transparent_60%)]" />
            <div className="container px-4 md:px-6 mx-auto max-w-6xl relative">
                <SectionHeading
                    eyebrow={tHome('badge')}
                    title={tHome('title')}
                    subtitle={tHome('subtitle')}
                />

                <div className="mt-12 space-y-4">
                    {items.map((item, index) => (
                        <motion.details
                            key={item.question}
                            initial={{ opacity: 0, y: 16 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: index * 0.05 }}
                            className="group rounded-2xl border border-border/60 bg-card/70 px-6 py-5 shadow-sm"
                        >
                            <summary className="flex cursor-pointer list-none items-center justify-between text-left text-base font-semibold text-foreground">
                                <span>{item.question}</span>
                                <span className="ml-4 flex h-8 w-8 items-center justify-center rounded-full border border-border/60 bg-background/80 text-muted-foreground transition-transform duration-300 group-open:rotate-180">
                                    <ChevronDown size={16} />
                                </span>
                            </summary>
                            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                                {item.answer}
                            </p>
                        </motion.details>
                    ))}
                </div>

                <div className="mt-10 text-center text-sm text-muted-foreground">
                    {tHome('footer')} <Link href="/contact" className="text-primary hover:underline">{tHome('contactLink')}</Link>
                </div>
            </div>
        </section>
    );
}
