'use client';

import Link from 'next/link';
import { Sparkles, ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';

export default function TermsPage() {
    const t = useTranslations('legal');
    const tt = useTranslations('legal.terms');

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
                <h1 className="text-3xl font-bold">{tt('title')}</h1>
            </div>

            <div className="prose prose-invert prose-violet max-w-none space-y-8">
                <p className="text-muted-foreground">
                    {t('lastUpdated', { date: 'December 20, 2024' })}
                </p>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s1_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s1_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s2_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s2_p1')}
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tt.raw('s2_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s3_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s3_p1')}
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tt.raw('s3_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s4_title')}</h2>
                    <h3 className="text-lg font-medium text-white mt-4">{tt('s4_sub1')}</h3>
                    <p className="text-muted-foreground">
                        {tt('s4_sub1_p1')}
                    </p>

                    <h3 className="text-lg font-medium text-white mt-4">{tt('s4_sub2')}</h3>
                    <p className="text-muted-foreground">
                        {tt('s4_sub2_p1')}
                    </p>

                    <h3 className="text-lg font-medium text-white mt-4">{tt('s4_sub3')}</h3>
                    <p className="text-muted-foreground">
                        {tt('s4_sub3_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s5_title')}</h2>
                    <p className="text-muted-foreground">{tt('s5_p1')}</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tt.raw('s5_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s6_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s6_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s7_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s7_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s8_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s8_p1')}
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        {(tt.raw('s8_items') as string[]).map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s9_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s9_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s10_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s10_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s11_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s11_p1')}
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">{tt('s12_title')}</h2>
                    <p className="text-muted-foreground">
                        {tt('s12_p1')}
                    </p>
                    <p className="text-primary">support@mangalab.dev</p>
                </section>
            </div>
        </div>
    );
}
