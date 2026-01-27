"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';

import { Button, Card } from '@/components/ui';
import { COLOR_STYLES, RESOLUTIONS } from '@/config';
import { AlertCircle, ArrowLeft, Check, Sparkles, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';
import type { ProjectSettings } from './types';

type BootstrapSummary = {
    query: string | null;
    sources: string[];
    characters: number;
    references: number;
    palettes: number;
    embeddings: number;
    profiles: number;
};

type BootstrapStatus = {
    enabled: boolean;
    status: string;
    summary: BootstrapSummary;
    canRetry: boolean;
    job: {
        id: string;
        status: string;
        createdAt: string;
        startedAt: string | null;
        completedAt: string | null;
        lastError: string | null;
    } | null;
};

interface ProjectReviewStepProps {
    projectName: string;
    settings: ProjectSettings;
    selectedPagesCount: number;
    creditsRequired: number;
    estimatedMinutes: number;
    userCredits: number | null;
    isUnlimited: boolean;
    isAuthenticated: boolean;
    isLoading: boolean;
    onBack: () => void;
    onSubmit: () => void;
    onGetCredits: () => void;
    onSelectFewerPages: () => void;
}

export function ProjectReviewStep({
    projectName,
    settings,
    selectedPagesCount,
    creditsRequired,
    estimatedMinutes,
    userCredits,
    isUnlimited,
    isAuthenticated,
    isLoading,
    onBack,
    onSubmit,
    onGetCredits,
    onSelectFewerPages,
}: ProjectReviewStepProps) {
    const t = useTranslations('projects.new');
    const tSettings = useTranslations('projects.new.settings');
    const tReview = useTranslations('projects.new.review');
    const tSeries = useTranslations('series');

    const resolution = RESOLUTIONS.find(
        (res) => `${res.value}_${res.model.toUpperCase()}` === `${settings.resolution}_${settings.aiModel}`
    );
    const creditsPerPage = resolution?.credits || 1;
    const isInsufficientCredits = isAuthenticated && !isUnlimited && (userCredits ?? 0) < creditsRequired;
    const seriesLabel = settings.seriesName?.trim() || tReview('seriesUnknown');
    const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus | null>(null);
    const [bootstrapLoading, setBootstrapLoading] = useState(false);
    const [bootstrapError, setBootstrapError] = useState('');
    const [bootstrapRetrying, setBootstrapRetrying] = useState(false);

    const bootstrapStatusLabel = useMemo<Record<string, string>>(() => ({
        idle: tSeries('bootstrap.statusIdle'),
        queued: tSeries('bootstrap.statusQueued'),
        running: tSeries('bootstrap.statusRunning'),
        completed: tSeries('bootstrap.statusCompleted'),
        failed: tSeries('bootstrap.statusFailed'),
        skipped: tSeries('bootstrap.statusSkipped'),
    }), [tSeries]);

    const resolvedBootstrapStatus = bootstrapStatus?.status ?? 'idle';
    const bootstrapBadgeClass = useMemo(() => {
        if (resolvedBootstrapStatus === 'running' || resolvedBootstrapStatus === 'queued') {
            return 'border-blue-500/40 bg-blue-500/10 text-blue-600';
        }
        if (resolvedBootstrapStatus === 'completed') {
            return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600';
        }
        if (resolvedBootstrapStatus === 'failed') {
            return 'border-destructive/40 bg-destructive/10 text-destructive';
        }
        if (resolvedBootstrapStatus === 'skipped') {
            return 'border-amber-500/40 bg-amber-500/10 text-amber-600';
        }
        return 'border-border/60 bg-muted/40 text-muted-foreground';
    }, [resolvedBootstrapStatus]);

    const fetchBootstrapStatus = useCallback(async () => {
        if (!settings.seriesId || !isAuthenticated) return;
        setBootstrapLoading(true);
        setBootstrapError('');
        try {
            const response = await fetch(`/api/series/${settings.seriesId}/bootstrap`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || tSeries('errors.loadSeriesDetail'));
            }
            setBootstrapStatus(data as BootstrapStatus);
        } catch (error) {
            const message = error instanceof Error ? error.message : tSeries('errors.loadSeriesDetail');
            setBootstrapError(message);
        } finally {
            setBootstrapLoading(false);
        }
    }, [settings.seriesId, isAuthenticated, tSeries]);

    const handleBootstrapRetry = useCallback(async () => {
        if (!settings.seriesId || !isAuthenticated) return;
        setBootstrapRetrying(true);
        setBootstrapError('');
        try {
            const response = await fetch(`/api/series/${settings.seriesId}/bootstrap`, {
                method: 'POST',
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || tSeries('errors.loadSeriesDetail'));
            }
            await fetchBootstrapStatus();
        } catch (error) {
            const message = error instanceof Error ? error.message : tSeries('errors.loadSeriesDetail');
            setBootstrapError(message);
        } finally {
            setBootstrapRetrying(false);
        }
    }, [settings.seriesId, isAuthenticated, fetchBootstrapStatus, tSeries]);

    useEffect(() => {
        if (!settings.seriesId || !isAuthenticated) {
            setBootstrapStatus(null);
            return;
        }
        fetchBootstrapStatus();
    }, [settings.seriesId, isAuthenticated, fetchBootstrapStatus]);

    const formatEstimateTime = (minutes: number) => {
        if (minutes <= 0) return tSettings('estimate.none');
        if (minutes < 60) return tSettings('estimate.minutes', { count: minutes });
        const hours = Math.floor(minutes / 60);
        const remainder = minutes % 60;
        if (remainder === 0) return tSettings('estimate.hours', { count: hours });
        return tSettings('estimate.hoursMinutes', { hours, minutes: remainder });
    };

    return (
        <Card variant="glass" className="p-8 space-y-8 animate-in fade-in slide-in-from-right-8 duration-500 bg-card/60 border-border">
            <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-500/20">
                    <Check size={32} className="text-green-500" />
                </div>
                <h1 className="text-3xl font-display font-bold text-foreground">{tReview('title')}</h1>
                <p className="text-muted-foreground">{tReview('subtitle')}</p>
            </div>

            {isInsufficientCredits && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                    <AlertCircle className="text-red-500 mt-0.5 flex-shrink-0" size={20} />
                    <div className="space-y-1">
                        <h3 className="font-bold text-red-400">{tReview('insufficientTitle')}</h3>
                        <p className="text-sm text-red-300/80">
                            {tReview('insufficientDesc', {
                                required: creditsRequired,
                                available: userCredits ?? 0
                            })}
                        </p>
                        <div className="pt-2 flex gap-3">
                            <Button size="sm" variant="outline" className="h-8 border-red-500/30 text-red-400 hover:bg-red-500/10" onClick={onGetCredits}>
                                {tReview('getCredits')}
                            </Button>
                            <Button size="sm" variant="ghost" className="h-8 text-red-300 hover:text-white" onClick={onSelectFewerPages}>
                                {tReview('fewerPages')}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-muted/30 rounded-2xl border border-border/50">
                <div className="space-y-4">
                    <div>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('projectName')}</h3>
                        <p className="text-lg font-medium text-foreground">{projectName}</p>
                    </div>
                    <div>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('series')}</h3>
                        <p className="text-sm font-medium text-foreground">{seriesLabel}</p>
                    </div>
                    <div>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('operations')}</h3>
                        <div className="flex gap-2">
                            {settings.colorize && <span className="text-xs bg-primary/20 text-primary px-2 py-1 rounded border border-primary/20">{tSettings('colorize.title')}</span>}
                            {settings.translate && <span className="text-xs bg-secondary/20 text-secondary px-2 py-1 rounded border border-secondary/20">{tSettings('translate.title')}</span>}
                        </div>
                    </div>
                    <div>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('pagesSelected')}</h3>
                        <p className="text-sm font-medium text-foreground">{tReview('pagesCount', { count: selectedPagesCount })}</p>
                    </div>
                </div>

                <div className="space-y-4">
                    {settings.colorize && (
                        <div>
                            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('colorStyle')}</h3>
                            <p className="text-sm font-medium flex items-center gap-2 text-foreground">
                                {COLOR_STYLES.find(s => s.value === settings.colorStyle)?.icon}
                                {tSettings(`styles.${settings.colorStyle}.label`)}
                            </p>
                        </div>
                    )}
                    {settings.translate && (
                        <div>
                            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('targetLang')}</h3>
                            <p className="text-sm font-medium text-foreground">
                                {settings.useCustomLang
                                    ? settings.customLang
                                    : tSettings(`languages.${settings.targetLang}`)}
                            </p>
                        </div>
                    )}
                    <div>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{tReview('resolution')}</h3>
                        <p className="text-sm font-medium text-foreground flex items-center gap-2">
                            {tSettings(`resolutions.${settings.resolution}.label`)}
                            {settings.aiModel === 'PRO' && (
                                <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded font-bold uppercase">PRO</span>
                            )}
                        </p>
                    </div>

                    <div className="pt-3 border-t border-border/50">
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">{tReview('costBreakdown')}</h3>
                        <div className="space-y-1.5">
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">{tReview('creditsPerPageLabel')}</span>
                                <span className="text-foreground font-medium">{creditsPerPage}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">{tReview('pagesSelectedLabel')}</span>
                                <span className="text-foreground font-medium">{selectedPagesCount}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">{tReview('estimatedTime')}</span>
                                <span className="text-foreground font-medium">{formatEstimateTime(estimatedMinutes)}</span>
                            </div>
                            <div className="flex justify-between text-base font-bold pt-2 border-t border-border/30">
                                <span className="text-foreground flex items-center gap-1.5">
                                    <Zap size={14} className="text-yellow-400" />
                                    {tReview('totalCost')}
                                </span>
                                <span className="text-primary">{tReview('totalCostValue', { count: creditsRequired })}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {settings.seriesId && isAuthenticated && (
                <div className="rounded-2xl border border-border/50 bg-muted/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {tSeries('bootstrap.title')}
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={fetchBootstrapStatus}
                                disabled={bootstrapLoading}
                            >
                                {tSeries('bootstrap.refresh')}
                            </Button>
                            {bootstrapStatus?.canRetry && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleBootstrapRetry}
                                    isLoading={bootstrapRetrying}
                                    disabled={bootstrapLoading}
                                >
                                    {tSeries('bootstrap.retry')}
                                </Button>
                            )}
                        </div>
                    </div>

                    {bootstrapLoading ? (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            {tSeries('bootstrap.loading')}
                        </div>
                    ) : bootstrapError ? (
                        <div className="text-xs text-destructive">{bootstrapError}</div>
                    ) : bootstrapStatus ? (
                        <div className="space-y-2 text-xs text-muted-foreground">
                            <div className="flex items-center gap-2">
                                <span className="uppercase tracking-wide">{tSeries('bootstrap.statusLabel')}</span>
                                <span
                                    className={cn(
                                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide",
                                        bootstrapBadgeClass
                                    )}
                                >
                                    {bootstrapStatusLabel[resolvedBootstrapStatus] ?? tSeries('bootstrap.statusIdle')}
                                </span>
                            </div>
                            {!bootstrapStatus.job ? (
                                <div>{tSeries('bootstrap.summaryEmpty')}</div>
                            ) : (
                                <>
                                    {bootstrapStatus.summary.query && (
                                        <div>{tSeries('bootstrap.queryLabel', { query: bootstrapStatus.summary.query })}</div>
                                    )}
                                    {bootstrapStatus.summary.sources.length > 0 && (
                                        <div>{tSeries('bootstrap.sourcesLabel', { sources: bootstrapStatus.summary.sources.join(', ') })}</div>
                                    )}
                                    <div>
                                        {tSeries('bootstrap.countsLabel', {
                                            characters: bootstrapStatus.summary.characters,
                                            references: bootstrapStatus.summary.references,
                                            palettes: bootstrapStatus.summary.palettes,
                                            embeddings: bootstrapStatus.summary.embeddings,
                                            profiles: bootstrapStatus.summary.profiles,
                                        })}
                                    </div>
                                    {bootstrapStatus.job?.lastError && (
                                        <div className="text-destructive">
                                            {tSeries('bootstrap.lastError', { error: bootstrapStatus.job.lastError })}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="text-xs text-muted-foreground">{tSeries('bootstrap.summaryEmpty')}</div>
                    )}
                </div>
            )}

            <div className="flex justify-between pt-6 border-t border-border/50">
                <Button variant="ghost" onClick={onBack} icon={ArrowLeft}>{t('back')}</Button>
                <Button
                    variant="cosmic"
                    onClick={onSubmit}
                    isLoading={isLoading}
                    icon={Sparkles}
                    className={cn(
                        "px-8 shadow-[0_0_30px_rgba(124,58,237,0.4)] hover:shadow-[0_0_50px_rgba(124,58,237,0.6)]",
                        isInsufficientCredits && "opacity-50 cursor-not-allowed grayscale"
                    )}
                    disabled={!projectName || (!settings.colorize && !settings.translate) || isInsufficientCredits}
                >
                    {tReview('start')}
                </Button>
            </div>
        </Card>
    );
}

export default ProjectReviewStep;
