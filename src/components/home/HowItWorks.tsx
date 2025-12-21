'use client';

import { motion } from 'framer-motion';
import { Upload, Wand2, Download, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const steps = [
    {
        number: '01',
        icon: Upload,
        title: 'Upload Your Manga',
        description: 'Drop your black & white manga pages. We support PNG, JPG, and PDF files up to 50 pages at once.',
        color: 'from-violet-500 to-purple-600',
        iconBg: 'bg-violet-500/10 text-violet-500 border-violet-500/20'
    },
    {
        number: '02',
        icon: Wand2,
        title: 'AI Works Its Magic',
        description: 'Our advanced AI analyzes each panel, understands context, and applies professional-grade colorization.',
        color: 'from-cyan-500 to-blue-600',
        iconBg: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20'
    },
    {
        number: '03',
        icon: Download,
        title: 'Download & Enjoy',
        description: 'Get your colored manga in HD quality. Edit translations, adjust colors, and export as PDF or ZIP.',
        color: 'from-pink-500 to-rose-600',
        iconBg: 'bg-pink-500/10 text-pink-500 border-pink-500/20'
    }
];

export function HowItWorks() {
    return (
        <section className="py-32 relative overflow-hidden" id="how-it-works">
            {/* Background decoration */}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/5 to-transparent pointer-events-none" />

            <div className="container px-4 md:px-6 mx-auto max-w-7xl relative">
                <div className="text-center mb-20">
                    <motion.span
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6"
                    >
                        Simple Process
                    </motion.span>
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.1 }}
                        className="text-4xl md:text-5xl font-bold mb-6"
                    >
                        How It Works
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-xl text-muted-foreground max-w-2xl mx-auto"
                    >
                        Transform your manga in three simple steps
                    </motion.p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
                    {/* Connection line */}
                    <div className="hidden md:block absolute top-24 left-[16.5%] right-[16.5%] h-0.5 bg-gradient-to-r from-violet-500 via-cyan-500 to-pink-500 opacity-20" />

                    {steps.map((step, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 30 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: i * 0.15 }}
                            className="relative group"
                        >
                            <div className="flex flex-col items-center text-center p-8 rounded-3xl bg-card/50 border border-border/50 backdrop-blur-sm hover:border-primary/30 transition-all duration-300 hover:-translate-y-2 hover:shadow-xl">
                                {/* Step number */}
                                <div className={cn(
                                    "absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-xs font-bold bg-gradient-to-r text-white shadow-lg",
                                    step.color
                                )}>
                                    STEP {step.number}
                                </div>

                                {/* Icon */}
                                <div className={cn(
                                    "w-20 h-20 rounded-2xl flex items-center justify-center mb-6 border transition-transform duration-300 group-hover:scale-110",
                                    step.iconBg
                                )}>
                                    <step.icon size={36} />
                                </div>

                                <h3 className="text-xl font-bold mb-3 text-foreground">{step.title}</h3>
                                <p className="text-muted-foreground leading-relaxed">{step.description}</p>
                            </div>

                            {/* Arrow between steps */}
                            {i < steps.length - 1 && (
                                <div className="hidden md:flex absolute top-24 -right-4 z-10 w-8 h-8 rounded-full bg-background border border-border items-center justify-center text-muted-foreground">
                                    <ArrowRight size={16} />
                                </div>
                            )}
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
