'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

type SectionHeadingProps = {
    eyebrow?: ReactNode;
    title: ReactNode;
    subtitle?: ReactNode;
    align?: 'left' | 'center';
    className?: string;
};

const fadeUp = {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0 },
};

export function SectionHeading({
    eyebrow,
    title,
    subtitle,
    align = 'center',
    className,
}: SectionHeadingProps) {
    const isCentered = align === 'center';

    return (
        <div
            className={cn(
                'space-y-4',
                isCentered ? 'mx-auto text-center' : 'text-left',
                className
            )}
        >
            {eyebrow ? (
                <motion.div
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, margin: '-10% 0px' }}
                    variants={fadeUp}
                    className={cn(
                        'inline-flex items-center gap-3 rounded-full border border-border/60 bg-card/70 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground',
                        isCentered ? 'mx-auto' : ''
                    )}
                >
                    <span className="h-px w-6 bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
                    {eyebrow}
                    <span className="h-px w-6 bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
                </motion.div>
            ) : null}

            <motion.h2
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, margin: '-10% 0px' }}
                variants={fadeUp}
                transition={{ delay: 0.05 }}
                className="text-4xl md:text-5xl font-bold tracking-tight font-heading text-foreground"
            >
                {title}
            </motion.h2>

            {subtitle ? (
                <motion.p
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, margin: '-10% 0px' }}
                    variants={fadeUp}
                    transition={{ delay: 0.1 }}
                    className={cn(
                        'text-lg text-muted-foreground',
                        isCentered ? 'max-w-2xl mx-auto' : 'max-w-xl'
                    )}
                >
                    {subtitle}
                </motion.p>
            ) : null}
        </div>
    );
}
