'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { useSession } from 'next-auth/react';

import { useTranslations } from 'next-intl';

export function CTA() {
    const { data: session } = useSession();
    const t = useTranslations('home.cta');

    return (
        <section className="py-32 relative overflow-hidden">
            <div className="container px-4 md:px-6 mx-auto max-w-5xl relative">
                <div className="relative p-12 md:p-20 rounded-[3rem] bg-gradient-to-br from-primary/95 via-primary to-violet-600 overflow-hidden shadow-2xl">
                    {/* Background decorations */}
                    <div className="absolute top-0 right-0 w-96 h-96 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
                    <div className="absolute bottom-0 left-0 w-64 h-64 bg-cyan-400/20 rounded-full translate-y-1/2 -translate-x-1/2 blur-[100px]" />

                    <div className="relative text-center space-y-8">
                        <motion.h2
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            className="text-4xl md:text-6xl font-bold text-white tracking-tight"
                        >
                            {t('title')}
                        </motion.h2>
                        <motion.p
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.1 }}
                            className="text-xl text-white/80 max-w-2xl mx-auto leading-relaxed"
                        >
                            {session ? t('subtitleLogged') : t('subtitleGuest')}
                        </motion.p>
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.2 }}
                            className="flex flex-col sm:flex-row justify-center gap-4 pt-4"
                        >
                            <Link href={session ? "/dashboard" : "/register"}>
                                <Button size="xl" variant="ghost" className="w-full sm:w-auto bg-white text-primary hover:bg-white/90 hover:scale-105 transition-all rounded-2xl px-10">
                                    {session ? t('buttonLogged') : t('buttonGuest')}
                                </Button>
                            </Link>
                            <Link href="/pricing">
                                <Button size="xl" variant="glass" className="w-full sm:w-auto rounded-2xl px-10">
                                    {t('buttonSecondary')}
                                </Button>
                            </Link>
                        </motion.div>
                        <p className="text-sm text-white/70">{t('note')}</p>
                    </div>
                </div>
            </div>
        </section>
    );
}
