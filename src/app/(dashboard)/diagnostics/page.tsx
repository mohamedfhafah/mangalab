'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Card } from '@/components/ui';
import { InlineErrorHelp } from '@/components/common/InlineErrorHelp';
import { AlertTriangle, CheckCircle2, Loader2, Activity } from 'lucide-react';
import type { PageAnalysisResult } from '@/lib/ai/analysis';

type DiagnosticResult = {
    analysis: PageAnalysisResult | null;
    colorizedImage: string | null;
    timings: { analyzeMs: number | null; colorizeMs: number | null };
};

export default function DiagnosticsPage() {
    const t = useTranslations('diagnostics');
    const tCommon = useTranslations('common');
    const { data: session, status } = useSession();
    const router = useRouter();
    const isAdmin = session?.user?.isAdmin === true;
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<DiagnosticResult | null>(null);

    useEffect(() => {
        if (status === 'authenticated' && !isAdmin) {
            router.replace('/dashboard');
        }
    }, [status, isAdmin, router]);

    if (status === 'loading') {
        return (
            <div className="min-h-screen flex items-center justify-center p-6 text-muted-foreground">
                {tCommon('loading')}
            </div>
        );
    }

    if (status === 'authenticated' && !isAdmin) {
        return null;
    }

    const handleRun = async () => {
        setIsRunning(true);
        setError('');
        setResult(null);

        try {
            const response = await fetch('/api/diagnostics', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ runAnalyze: true, runColorize: true }),
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('error'));
            }
            setResult(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('error'));
        } finally {
            setIsRunning(false);
        }
    };

    const analysisRows = result?.analysis ? [
        { label: t('analysis.isMangaPage'), value: result.analysis.isMangaPage ? tCommon('yes') : tCommon('no') },
        { label: t('analysis.isBlankPage'), value: result.analysis.isBlankPage ? tCommon('yes') : tCommon('no') },
        { label: t('analysis.hasText'), value: result.analysis.hasText ? tCommon('yes') : tCommon('no') },
        { label: t('analysis.textLanguage'), value: result.analysis.textLanguage || t('analysis.unknown') },
        { label: t('analysis.confidence'), value: `${Math.round(result.analysis.confidence * 100)}%` },
        { label: t('analysis.description'), value: result.analysis.description },
    ] : [];

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-8">
            <div className="space-y-2 border-b border-border pb-6">
                <div className="flex items-center gap-2 text-primary">
                    <Activity className="h-5 w-5" />
                    <h1 className="text-3xl font-bold text-foreground">{t('title')}</h1>
                </div>
                <p className="text-muted-foreground">{t('subtitle')}</p>
            </div>

            <Card className="p-6 md:p-8 space-y-6">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-semibold text-foreground">{t('run.title')}</h2>
                        <p className="text-sm text-muted-foreground">{t('run.subtitle')}</p>
                    </div>
                    <Button variant="cosmic" onClick={handleRun} disabled={isRunning}>
                        {isRunning ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                {t('run.running')}
                            </>
                        ) : (
                            t('run.button')
                        )}
                    </Button>
                </div>

                {error && (
                    <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-destructive text-sm">
                        <p className="flex items-center gap-2 font-medium">
                            <AlertTriangle className="h-4 w-4" />
                            {t('run.failed')}
                        </p>
                        <p className="mt-1">{error}</p>
                        <InlineErrorHelp error={error} />
                    </div>
                )}

                {result && (
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-300">
                        <p className="flex items-center gap-2 font-medium">
                            <CheckCircle2 className="h-4 w-4" />
                            {t('run.success')}
                        </p>
                    </div>
                )}
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
                <Card className="p-6 space-y-4">
                    <h3 className="text-lg font-semibold text-foreground">{t('sample.title')}</h3>
                    <p className="text-sm text-muted-foreground">{t('sample.subtitle')}</p>
                    <img
                        src="/images/showcase/manga-before.png"
                        alt={t('sample.alt')}
                        className="w-full rounded-xl border border-border object-contain bg-black/20"
                    />
                </Card>

                <Card className="p-6 space-y-4">
                    <h3 className="text-lg font-semibold text-foreground">{t('output.title')}</h3>
                    <p className="text-sm text-muted-foreground">{t('output.subtitle')}</p>
                    {result?.colorizedImage ? (
                        <img
                            src={result.colorizedImage}
                            alt={t('output.alt')}
                            className="w-full rounded-xl border border-border object-contain bg-black/20"
                        />
                    ) : (
                        <div className="flex items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 py-12 text-sm text-muted-foreground">
                            {t('output.placeholder')}
                        </div>
                    )}
                </Card>
            </div>

            <Card className="p-6 space-y-4">
                <h3 className="text-lg font-semibold text-foreground">{t('analysis.title')}</h3>
                <p className="text-sm text-muted-foreground">{t('analysis.subtitle')}</p>
                {analysisRows.length === 0 ? (
                    <div className="text-sm text-muted-foreground">{t('analysis.placeholder')}</div>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                        {analysisRows.map(row => (
                            <div key={row.label} className="rounded-lg border border-border/60 bg-card/40 p-3">
                                <div className="text-xs text-muted-foreground">{row.label}</div>
                                <div className="text-sm text-foreground mt-1">{row.value}</div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            <Card className="p-6 space-y-4">
                <h3 className="text-lg font-semibold text-foreground">{t('timings.title')}</h3>
                <p className="text-sm text-muted-foreground">{t('timings.subtitle')}</p>
                {result?.timings ? (
                    <div className="flex flex-col gap-2 text-sm">
                        <div className="flex items-center justify-between rounded-lg border border-border/60 bg-card/40 p-3">
                            <span>{t('timings.analysis')}</span>
                            <span className="font-medium text-foreground">
                                {result.timings.analyzeMs !== null ? `${result.timings.analyzeMs} ms` : t('timings.notRun')}
                            </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg border border-border/60 bg-card/40 p-3">
                            <span>{t('timings.colorize')}</span>
                            <span className="font-medium text-foreground">
                                {result.timings.colorizeMs !== null ? `${result.timings.colorizeMs} ms` : t('timings.notRun')}
                            </span>
                        </div>
                    </div>
                ) : (
                    <div className="text-sm text-muted-foreground">{t('timings.placeholder')}</div>
                )}
            </Card>
        </div>
    );
}
