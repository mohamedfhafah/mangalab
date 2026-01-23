'use client';

import Link from 'next/link';
import { Sparkles, ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';

export default function PrivacyPage() {
    const t = useTranslations('legal');
    const tp = useTranslations('legal.privacy');

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
            <Link href="/" className="inline-flex items-center gap-2 text-primary hover:underline mb-8">
                <ArrowLeft size={16} />
                {t('backToHome')}
            </Link>

            <div className="flex items-center gap-3 mb-8">
                <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-br from-primary to-secondary rounded-lg text-white">
                    <Sparkles size={20} fill="currentColor" />
                </div>
                <h1 className="text-3xl font-bold">{tp('title')}</h1>
            </div>

            <div className="prose prose-invert prose-violet max-w-none space-y-8">
                <p className="text-muted-foreground">
                    {t('lastUpdated', { date: 'December 20, 2024' })}
                </p>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s1_title')}</h2>
                    <p className="text-muted-foreground">
                        {tp('s1_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s2_title')}</h2>
                    <h3 className="text-lg font-medium text-white mt-4">{tp('s2_sub1')}</h3>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tp.raw('s2_sub1_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>

                    <h3 className="text-lg font-medium text-white mt-4">{tp('s2_sub2')}</h3>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tp.raw('s2_sub2_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>

                    <h3 className="text-lg font-medium text-white mt-4">{tp('s2_sub3')}</h3>
                    <p className="text-muted-foreground">
                        {tp('s2_sub3_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s3_title')}</h2>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tp.raw('s3_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s4_title')}</h2>
                    <p className="text-muted-foreground">
                        {tp('s4_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s5_title')}</h2>
                    <p className="text-muted-foreground">{tp('s5_p1')}</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tp.raw('s5_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s6_title')}</h2>
                    <p className="text-muted-foreground">{tp('s6_p1')}</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tp.raw('s6_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s7_title')}</h2>
                    <p className="text-muted-foreground">
                        {tp('s7_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s8_title')}</h2>
                    <p className="text-muted-foreground">
                        {tp('s8_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s9_title')}</h2>
                    <p className="text-muted-foreground">
                        {tp('s9_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tp('s10_title')}</h2>
                    <p className="text-muted-foreground">
                        {tp('s10_p1')}
                    </p>
                    <p className="text-primary">support@mangalab.dev</p>
                </section>
            </div>
        </div>
    );
}
