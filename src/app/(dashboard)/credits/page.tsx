'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Zap, ChevronDown, ChevronRight, FileImage, Clock, TrendingDown, Folder, Image as ImageIcon, CheckCircle,
    XCircle, Loader2, ArrowLeft, Infinity, BarChart3, CreditCard, ArrowUpRight, ArrowDownRight, List
} from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useLocale, useTranslations } from 'next-intl';

const logger = createLogger('credits-page');

interface PageDetail {
    id: string;
    pageNumber: number;
    status: string;
    creditsUsed: number;
    processedAt: string | null;
}

interface ProjectCredits {
    id: string;
    name: string;
    status: string;
    operations: string[];
    resolution: string;
    creditsPerPage: number;
    colorStyle: string;
    targetLang: string;
    totalPages: number;
    processedPages: number;
    creditsUsed: number;
    createdAt: string;
    updatedAt: string;
    pages: PageDetail[];
}

interface CreditsData {
    user: {
        credits: number;
        plan: string;
        isUnlimited: boolean;
    };
    summary: {
        totalCreditsUsed: number;
        totalPagesProcessed: number;
        totalProjects: number;
    };
    monthlyBreakdown: { month: string; credits: number }[];
    ledger: LedgerEntry[];
    projects: ProjectCredits[];
}

type LedgerEntry = {
    id: string;
    kind: 'USAGE' | 'ADDITION';
    credits: number;
    createdAt: string;
    projectId?: string | null;
    projectName?: string | null;
    source?: string | null;
};

const statusIcons: Record<string, typeof CheckCircle> = {
    COMPLETED: CheckCircle,
    PROCESSING: Loader2,
    FAILED: XCircle,
    PENDING: Clock,
    SKIPPED: XCircle,
};

const statusColors: Record<string, string> = {
    COMPLETED: 'text-green-500',
    PROCESSING: 'text-yellow-500 animate-spin',
    FAILED: 'text-red-500',
    PENDING: 'text-muted-foreground',
    SKIPPED: 'text-orange-500',
};

export default function CreditsHistoryPage() {
    const t = useTranslations('creditsHistory');
    const locale = useLocale();
    const [data, setData] = useState<CreditsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
    const [ledgerFilter, setLedgerFilter] = useState<'all' | 'usage' | 'additions'>('all');

    useEffect(() => {
        fetchCreditsHistory();
    }, []);

    const fetchCreditsHistory = async () => {
        try {
            const res = await fetch('/api/user/credits/history');
            if (res.ok) {
                const result = await res.json();
                setData(result);
            }
        } catch (error) {
            logger.error('Failed to fetch credits history', error);
        } finally {
            setLoading(false);
        }
    };

    const toggleProject = (projectId: string) => {
        const newExpanded = new Set(expandedProjects);
        if (newExpanded.has(projectId)) {
            newExpanded.delete(projectId);
        } else {
            newExpanded.add(projectId);
        }
        setExpandedProjects(newExpanded);
    };

    const formatDate = (dateStr: string) => {
        return new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(dateStr));
    };

    const formatTargetLang = (lang: string) => (
        lang && lang.length <= 5 ? lang.toUpperCase() : lang
    );

    const formatRelativeDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffDays = Math.floor(diffMs / 86400000);
        const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

        if (diffDays < 7) return formatter.format(-diffDays, 'day');
        if (diffDays < 30) return formatter.format(-Math.floor(diffDays / 7), 'week');
        return formatter.format(-Math.floor(diffDays / 30), 'month');
    };

    const formatMonth = (dateStr: string) => {
        return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(new Date(dateStr));
    };

    const formatNumber = (value: number) => {
        return new Intl.NumberFormat(locale).format(value);
    };

    const formatOperations = (operations: string[]) => {
        if (operations.length === 0) {
            return t('operations.none');
        }

        const labels = operations.map(operation => {
            if (operation === 'COLORIZE') return t('operations.colorize');
            if (operation === 'TRANSLATE') return t('operations.translate');
            return operation;
        });
        return labels.join(t('operations.separator'));
    };

    const formatStatus = (status: string) => {
        switch (status) {
            case 'COMPLETED':
                return t('status.completed');
            case 'PROCESSING':
                return t('status.processing');
            case 'FAILED':
                return t('status.failed');
            case 'PENDING':
                return t('status.pending');
            case 'SKIPPED':
                return t('status.skipped');
            default:
                return status;
        }
    };

    const formatLedgerSource = (entry: LedgerEntry) => {
        if (entry.kind === 'USAGE') {
            if (entry.source === 'process_project') return t('ledger.sources.processProject');
            if (entry.source === 'colorize') return t('ledger.sources.colorize');
            if (entry.source === 'translate') return t('ledger.sources.translate');
            if (entry.source === 'analyze') return t('ledger.sources.analyze');
            return entry.source || t('ledger.sources.usage');
        }

        if (entry.source === 'CREDIT_PACK') return t('ledger.sources.creditPack');
        if (entry.source === 'SUBSCRIPTION') return t('ledger.sources.subscription');
        if (entry.source === 'SUBSCRIPTION_RENEWAL') return t('ledger.sources.subscriptionRenewal');
        return t('ledger.sources.addition');
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    <p className="text-muted-foreground">{t('loading')}</p>
                </div>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <XCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
                    <p className="text-foreground font-medium">{t('errorTitle')}</p>
                    <Button variant="secondary" className="mt-4" onClick={fetchCreditsHistory}>
                        {t('retry')}
                    </Button>
                </div>
            </div>
        );
    }

    const ledgerEntries = data.ledger.filter(entry => {
        if (ledgerFilter === 'usage') return entry.kind === 'USAGE';
        if (ledgerFilter === 'additions') return entry.kind === 'ADDITION';
        return true;
    });

    return (
        <div className="min-h-screen pt-24 pb-12">
            <div className="container max-w-6xl mx-auto px-4">
                {/* Header */}
                <div className="mb-8">
                    <Link href="/dashboard" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4">
                        <ArrowLeft size={16} />
                        {t('backToDashboard')}
                    </Link>
                    <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2">
                        {t('title')}
                    </h1>
                    <p className="text-muted-foreground">
                        {t('subtitle')}
                    </p>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                    <Card className="p-4 bg-card/50 border-border">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10">
                                {data.user.isUnlimited ? (
                                    <Infinity className="w-5 h-5 text-amber-500" />
                                ) : (
                                    <Zap className="w-5 h-5 text-primary" />
                                )}
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-foreground">
                                    {data.user.isUnlimited ? '∞' : data.user.credits}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {data.user.isUnlimited ? t('summary.unlimited') : t('summary.creditsLeft')}
                                </p>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-4 bg-card/50 border-border">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-red-500/10">
                                <TrendingDown className="w-5 h-5 text-red-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-foreground">{data.summary.totalCreditsUsed}</p>
                                <p className="text-xs text-muted-foreground">{t('summary.totalUsed')}</p>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-4 bg-card/50 border-border">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-green-500/10">
                                <ImageIcon className="w-5 h-5 text-green-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-foreground">{data.summary.totalPagesProcessed}</p>
                                <p className="text-xs text-muted-foreground">{t('summary.pagesProcessed')}</p>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-4 bg-card/50 border-border">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-cyan-500/10">
                                <Folder className="w-5 h-5 text-cyan-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-foreground">{data.summary.totalProjects}</p>
                                <p className="text-xs text-muted-foreground">{t('summary.projects')}</p>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Ledger */}
                <Card className="p-6 mb-8 bg-card/50 border-border">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                        <div className="flex items-center gap-3">
                            <List className="w-5 h-5 text-primary" />
                            <div>
                                <h2 className="font-bold text-foreground">{t('ledger.title')}</h2>
                                <p className="text-xs text-muted-foreground">{t('ledger.subtitle')}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {(['all', 'usage', 'additions'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setLedgerFilter(filter)}
                                    className={cn(
                                        "px-3 py-1.5 text-xs font-medium rounded-full border transition-colors",
                                        ledgerFilter === filter
                                            ? "border-primary bg-primary/10 text-primary"
                                            : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                                    )}
                                >
                                    {filter === 'all' && t('ledger.tabs.all')}
                                    {filter === 'usage' && t('ledger.tabs.usage')}
                                    {filter === 'additions' && t('ledger.tabs.additions')}
                                </button>
                            ))}
                        </div>
                    </div>
                    {ledgerEntries.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{t('ledger.empty')}</p>
                    ) : (
                        <div className="space-y-3">
                            {ledgerEntries.map(entry => {
                                const isUsage = entry.kind === 'USAGE';
                                const Icon = isUsage ? ArrowDownRight : ArrowUpRight;
                                return (
                                    <div key={entry.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
                                        <div className="flex items-start gap-3">
                                            <div className={cn(
                                                "p-2 rounded-lg",
                                                isUsage ? "bg-red-500/10 text-red-500" : "bg-emerald-500/10 text-emerald-500"
                                            )}>
                                                <Icon className="w-4 h-4" />
                                            </div>
                                            <div className="space-y-1">
                                                <div className="font-medium text-foreground">
                                                    {isUsage ? t('ledger.labels.usage') : t('ledger.labels.addition')}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {formatLedgerSource(entry)}
                                                </div>
                                                {isUsage && (
                                                    <div className="text-xs text-muted-foreground">
                                                        {entry.projectName
                                                            ? t('ledger.project', { name: entry.projectName })
                                                            : t('ledger.projectUnknown')}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 text-xs text-muted-foreground">
                                            <span className={cn(
                                                "text-sm font-semibold",
                                                isUsage ? "text-red-500" : "text-emerald-500"
                                            )}>
                                                {isUsage ? `-${formatNumber(entry.credits)}` : `+${formatNumber(entry.credits)}`}
                                            </span>
                                            <span>{formatRelativeDate(entry.createdAt)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </Card>

                {/* Monthly Chart */}
                {data.monthlyBreakdown.some(m => m.credits > 0) ? (
                    <Card className="p-6 mb-8 bg-card/50 border-border">
                        <div className="flex items-center gap-2 mb-4">
                            <BarChart3 className="w-5 h-5 text-primary" />
                            <h2 className="font-bold text-foreground">{t('monthlyUsage')}</h2>
                        </div>
                        <div className="flex items-end gap-2 h-32">
                            {data.monthlyBreakdown.slice().reverse().map((month, i) => {
                                const maxCredits = Math.max(...data.monthlyBreakdown.map(m => m.credits), 1);
                                const height = (month.credits / maxCredits) * 100;
                                return (
                                    <div key={i} className="flex-1 flex flex-col items-center gap-2">
                                        <div className="w-full relative flex items-end justify-center" style={{ height: '80px' }}>
                                            <motion.div
                                                initial={{ height: 0 }}
                                                animate={{ height: `${Math.max(height, 5)}%` }}
                                                className="w-full max-w-[40px] bg-gradient-to-t from-primary to-primary/50 rounded-t-lg"
                                            />
                                            {month.credits > 0 && (
                                                <span className="absolute -top-5 text-xs font-medium text-foreground">
                                                    {month.credits}
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-muted-foreground">{formatMonth(month.month)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                ) : (
                    <Card className="p-6 mb-8 bg-card/50 border-border">
                        <div className="flex items-center gap-2 mb-2">
                            <BarChart3 className="w-5 h-5 text-primary" />
                            <h2 className="font-bold text-foreground">{t('monthlyUsage')}</h2>
                        </div>
                        <p className="text-sm text-muted-foreground">{t('monthlyEmpty')}</p>
                    </Card>
                )}

                {/* Projects List */}
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-primary" />
                        {t('usageByProject')}
                    </h2>
                    <span className="text-sm text-muted-foreground">
                        {t('projectsCount', { count: data.projects.length })}
                    </span>
                </div>
                {data.projects.length > 0 && (
                    <p className="text-xs text-muted-foreground mb-4">
                        {t('estimateNote')}
                    </p>
                )}

                {data.projects.length === 0 ? (
                    <Card className="p-12 text-center bg-card/50 border-border">
                        <Folder className="w-12 h-12 mx-auto mb-4 text-muted-foreground/30" />
                        <p className="text-foreground font-medium mb-2">{t('empty.title')}</p>
                        <p className="text-sm text-muted-foreground mb-4">
                            {t('empty.description')}
                        </p>
                        <Link href="/projects/new">
                            <Button variant="cosmic">{t('empty.cta')}</Button>
                        </Link>
                    </Card>
                ) : (
                    <div className="space-y-3">
                        {data.projects.map((project) => {
                            const isExpanded = expandedProjects.has(project.id);
                            const StatusIcon = statusIcons[project.status] || Clock;

                            return (
                                <Card key={project.id} className="bg-card/50 border-border overflow-hidden">
                                    {/* Project Header */}
                                    <button
                                        onClick={() => toggleProject(project.id)}
                                        className="w-full p-4 flex items-center gap-4 hover:bg-muted/30 transition-colors"
                                    >
                                        <div className={cn(
                                            "p-2 rounded-lg",
                                            project.creditsUsed > 0 ? "bg-primary/10" : "bg-muted"
                                        )}>
                                            <FileImage className={cn(
                                                "w-5 h-5",
                                                project.creditsUsed > 0 ? "text-primary" : "text-muted-foreground"
                                            )} />
                                        </div>

                                        <div className="flex-1 text-left">
                                            <h3 className="font-semibold text-foreground truncate">
                                                {project.name}
                                            </h3>
                                            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                                                <span className="flex items-center gap-1">
                                                    <StatusIcon className={cn("w-3 h-3", statusColors[project.status])} />
                                                    {formatStatus(project.status)}
                                                </span>
                                                <span>{formatOperations(project.operations)}</span>
                                                <span>{formatRelativeDate(project.updatedAt)}</span>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4">
                                            <div className="text-right">
                                                <p className="text-lg font-bold text-foreground">
                                                    {project.creditsUsed}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase">
                                                    {t('project.creditsUsed')}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-medium text-foreground">
                                                    {project.processedPages}/{project.totalPages}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase">
                                                    {t('project.pages')}
                                                </p>
                                            </div>
                                            {isExpanded ? (
                                                <ChevronDown className="w-5 h-5 text-muted-foreground" />
                                            ) : (
                                                <ChevronRight className="w-5 h-5 text-muted-foreground" />
                                            )}
                                        </div>
                                    </button>

                                    {/* Pages Detail */}
                                    <AnimatePresence>
                                        {isExpanded && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                className="overflow-hidden"
                                            >
                                                <div className="px-4 pb-4 border-t border-border">
                                                    {/* Project Details */}
                                                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4 py-4 text-sm">
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">{t('project.details.resolution')}</p>
                                                            <p className="font-medium text-foreground">{project.resolution}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">{t('project.details.creditsPerPage')}</p>
                                                            <p className="font-medium text-primary">
                                                                {t('project.creditPerPageValue', { count: project.creditsPerPage || 1 })}
                                                            </p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">{t('project.details.colorStyle')}</p>
                                                            <p className="font-medium text-foreground">{project.colorStyle}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">{t('project.details.targetLanguage')}</p>
                                                            <p className="font-medium text-foreground">{formatTargetLang(project.targetLang)}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">{t('project.details.created')}</p>
                                                            <p className="font-medium text-foreground">{formatDate(project.createdAt)}</p>
                                                        </div>
                                                    </div>

                                                    {/* Pages Table */}
                                                    <div className="rounded-lg border border-border overflow-hidden">
                                                        <table className="w-full text-sm">
                                                            <thead className="bg-muted/50">
                                                                <tr>
                                                                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">{t('project.table.page')}</th>
                                                                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">{t('project.table.status')}</th>
                                                                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">{t('project.table.processed')}</th>
                                                                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground uppercase">{t('project.table.credits')}</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-border">
                                                                {project.pages.map((page) => {
                                                                    const PageStatusIcon = statusIcons[page.status] || Clock;
                                                                    return (
                                                                        <tr key={page.id} className="hover:bg-muted/30">
                                                                            <td className="px-4 py-2 text-foreground font-medium">
                                                                                {t('project.pageLabel', { number: page.pageNumber })}
                                                                            </td>
                                                                            <td className="px-4 py-2">
                                                                                <span className="flex items-center gap-1.5">
                                                                                    <PageStatusIcon className={cn("w-3 h-3", statusColors[page.status])} />
                                                                                    <span className="text-muted-foreground">{formatStatus(page.status)}</span>
                                                                                </span>
                                                                            </td>
                                                                            <td className="px-4 py-2 text-muted-foreground">
                                                                                {page.processedAt ? formatDate(page.processedAt) : '-'}
                                                                            </td>
                                                                            <td className="px-4 py-2 text-right">
                                                                                {page.creditsUsed > 0 ? (
                                                                                    <span className="text-primary font-semibold">-{page.creditsUsed}</span>
                                                                                ) : (
                                                                                    <span className="text-muted-foreground">0</span>
                                                                                )}
                                                                            </td>
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>

                                                    {/* Project Actions */}
                                                    <div className="flex justify-end gap-2 mt-4">
                                                        <Link href={`/projects/${project.id}`}>
                                                            <Button variant="secondary" size="sm">
                                                                {t('project.viewProject')}
                                                            </Button>
                                                        </Link>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </Card>
                            );
                        })}
                    </div>
                )}

                {/* Get More Credits CTA */}
                <Card className="mt-8 p-6 bg-gradient-to-r from-primary/10 to-cyan-500/10 border-primary/20">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                        <div>
                            <h3 className="font-bold text-foreground mb-1">{t('cta.title')}</h3>
                            <p className="text-sm text-muted-foreground">
                                {t('cta.subtitle')}
                            </p>
                        </div>
                        <Link href="/pricing">
                            <Button variant="cosmic">
                                {t('cta.button')}
                            </Button>
                        </Link>
                    </div>
                </Card>
            </div>
        </div>
    );
}
