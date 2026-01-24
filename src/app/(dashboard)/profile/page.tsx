'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Card, Button } from '@/components/ui';
import { Crown, Star, Sparkles, User, Zap, Folder, FileText, BarChart3, Settings, ArrowLeft, ArrowUpRight } from 'lucide-react';
import { cn, capitalize, getInitials } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations, useLocale } from 'next-intl';

const logger = createLogger('profile-page');

interface UserStats {
    user: {
        name: string;
        email: string;
        image: string | null;
        plan: string;
        credits: number;
        isUnlimited: boolean;
        memberSince: string;
        lastLogin: string | null;
        accountAgeDays: number;
    };
    projects: {
        total: number;
        breakdown: Record<string, number>;
    };
    pages: {
        total: number;
        completed: number;
        processingRate: number;
    };
    usage: {
        totalCreditsUsed: number;
        breakdown: Record<string, { count: number; credits: number }>;
        period: string;
    };
    recentActivity: {
        id: string;
        action: string;
        endpoint: string | null;
        credits: number;
        success: boolean;
        createdAt: string;
    }[];
}

export default function ProfilePage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const t = useTranslations('profile');
    const locale = useLocale();
    const [stats, setStats] = useState<UserStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
    const dateFormatter = useMemo(() => new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    }), [locale]);
    const dateTimeFormatter = useMemo(() => new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }), [locale]);
    const relativeFormatter = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }), [locale]);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        }
    }, [status, router]);

    useEffect(() => {
        const fetchStats = async () => {
            setLoading(true);
            setError(null);
            try {
                const res = await fetch('/api/user/stats');
                if (!res.ok) {
                    setError(res.status === 401 ? t('errors.unauthorized') : t('errors.loadFailed'));
                    return;
                }
                const data = await res.json();
                setStats(data);
            } catch (error) {
                logger.error('Failed to fetch stats', error);
                setError(t('errors.loadFailed'));
            } finally {
                setLoading(false);
            }
        };

        if (session) {
            fetchStats();
        }
    }, [session, t]);

    const formatNumber = (value?: number | null) => {
        if (value === null || value === undefined) return '--';
        return numberFormatter.format(value);
    };

    const formatPlan = (plan?: string | null) => {
        if (!plan) return 'Free';
        return plan.split('_').map(word => capitalize(word)).join(' ');
    };

    const formatDate = (value?: string | null) => {
        if (!value) return '--';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '--';
        return dateFormatter.format(date);
    };

    const formatRelativeTime = (value?: string | null) => {
        if (!value) return '--';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '--';

        const diffMs = date.getTime() - Date.now();
        const diffSeconds = Math.round(diffMs / 1000);
        const absSeconds = Math.abs(diffSeconds);
        if (absSeconds < 60) return relativeFormatter.format(diffSeconds, 'second');

        const diffMinutes = Math.round(diffSeconds / 60);
        if (Math.abs(diffMinutes) < 60) return relativeFormatter.format(diffMinutes, 'minute');

        const diffHours = Math.round(diffMinutes / 60);
        if (Math.abs(diffHours) < 24) return relativeFormatter.format(diffHours, 'hour');

        const diffDays = Math.round(diffHours / 24);
        if (Math.abs(diffDays) < 7) return relativeFormatter.format(diffDays, 'day');

        return dateTimeFormatter.format(date);
    };

    const actionIcons: Record<string, string> = {
        colorize: '🎨',
        translate: '🌍',
        analyze: '🔍',
        process: '⚙️',
    };

    const actionLabels: Record<string, string> = {
        colorize: t('usage.actions.colorize'),
        translate: t('usage.actions.translate'),
        analyze: t('usage.actions.analyze'),
        process: t('usage.actions.process'),
    };

    const formatAction = (action: string) => action.split('_').map(word => capitalize(word)).join(' ');

    // Get member badge based on account age
    const getMemberBadge = (days: number) => {
        if (days >= 365) return { label: t('badges.veteran'), icon: Crown, color: 'text-yellow-400', bg: 'bg-yellow-400/10 border-yellow-400/20' };
        if (days >= 180) return { label: t('badges.faithful'), icon: Star, color: 'text-purple-400', bg: 'bg-purple-400/10 border-purple-400/20' };
        if (days >= 30) return { label: t('badges.active'), icon: Sparkles, color: 'text-blue-400', bg: 'bg-blue-400/10 border-blue-400/20' };
        return { label: t('badges.new'), icon: User, color: 'text-green-400', bg: 'bg-green-400/10 border-green-400/20' };
    };

    if (loading) {
        return (
            <div className="min-h-screen pt-24 pb-12 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                    <p className="text-muted-foreground font-medium">{t('loading')}</p>
                </div>
            </div>
        );
    }

    if (error || !stats) {
        return (
            <div className="min-h-screen pt-24 pb-12 flex items-center justify-center px-6">
                <Card className="max-w-md w-full p-8 text-center space-y-4">
                    <h2 className="text-2xl font-bold">{t('errors.title')}</h2>
                    <p className="text-muted-foreground">{error ?? t('errors.loadFailed')}</p>
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Button onClick={() => window.location.reload()}>{t('errors.retry')}</Button>
                        <Link href="/dashboard">
                            <Button variant="secondary">{t('errors.back')}</Button>
                        </Link>
                    </div>
                </Card>
            </div>
        );
    }

    const badge = getMemberBadge(stats.user.accountAgeDays || 0);
    const plan = stats.user.plan || 'FREE';
    const planLabel = formatPlan(plan);
    const usageEntries = Object.entries(stats.usage.breakdown || {});
    const projectEntries = Object.entries(stats.projects.breakdown || {});
    const recentActivity = stats.recentActivity || [];

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-border pb-8">
                <div className="flex items-center gap-6">
                    <Link href="/dashboard" className="p-2 rounded-xl bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground transition-all">
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 className="text-4xl font-bold font-display bg-gradient-to-r from-foreground to-foreground/60 bg-clip-text text-transparent">
                            {t('title')}
                        </h1>
                        <p className="text-muted-foreground text-lg">
                            {t('subtitle')}
                        </p>
                    </div>
                </div>
                <div className="flex gap-3">
                    <Link href="/settings">
                        <Button variant="secondary" icon={Settings}>{t('settings')}</Button>
                    </Link>
                    <Link href="/pricing">
                        <Button variant="cosmic" icon={ArrowUpRight}>{t('upgrade')}</Button>
                    </Link>
                </div>
            </div>

            {/* Profile Card */}
            <Card variant="glass" className="p-8 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-32 bg-primary/5 rounded-full blur-3xl pointer-events-none -translate-y-1/2 translate-x-1/2" />

                <div className="flex flex-col md:flex-row items-center md:items-start gap-8 relative z-10">
                    <div className="w-32 h-32 rounded-full border-4 border-card shadow-2xl overflow-hidden bg-muted flex items-center justify-center text-3xl font-bold text-muted-foreground ring-2 ring-border/50">
                        {stats.user.image ? (
                            <Image
                                src={stats.user.image}
                                alt={stats.user.name}
                                width={128}
                                height={128}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span>{getInitials(stats.user.name || 'U')}</span>
                        )}
                    </div>

                    <div className="flex-1 text-center md:text-left space-y-4">
                        <div>
                            <h2 className="text-3xl font-bold">{stats.user.name}</h2>
                            <p className="text-muted-foreground text-lg">{stats.user.email}</p>
                        </div>

                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                            <span className={cn(
                                "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border",
                                plan === 'PRO_PLUS' ? "bg-gradient-to-r from-yellow-400/20 to-orange-500/20 border-yellow-500/50 text-yellow-300 shadow-[0_0_15px_rgba(234,179,8,0.2)]" :
                                    plan === 'PRO' ? "bg-purple-500/20 text-purple-400 border-purple-500/50" :
                                        "bg-muted text-muted-foreground border-border"
                            )}>
                                {planLabel}
                            </span>

                            <span className={cn(
                                "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5",
                                badge.bg, badge.color
                            )}>
                                <badge.icon size={12} />
                                {badge.label}
                            </span>
                        </div>
                    </div>

                    <div className="text-center md:text-right p-4 rounded-2xl bg-card/30 border border-border backdrop-blur-sm">
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider block mb-1">{t('memberSince')}</span>
                        <div className="text-lg font-bold text-foreground">
                            {formatDate(stats.user.memberSince)}
                        </div>
                        <div className="text-xs text-primary mt-1 font-mono">
                            {t('accountAge', { count: stats.user.accountAgeDays ?? 0 })}
                        </div>
                    </div>
                </div>
            </Card>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: t('stats.creditsRemaining'), value: stats.user.isUnlimited ? '∞' : formatNumber(stats.user.credits), icon: Zap, color: 'text-yellow-400', bg: 'bg-yellow-400/10' },
                    { label: t('stats.projectsCreated'), value: formatNumber(stats.projects.total), icon: Folder, color: 'text-purple-400', bg: 'bg-purple-400/10' },
                    {
                        label: t('stats.pagesProcessed'),
                        value: formatNumber(stats.pages.total),
                        icon: FileText,
                        color: 'text-cyan-400',
                        bg: 'bg-cyan-400/10',
                        meta: t('stats.processingRate', { count: stats.pages.processingRate }),
                    },
                    { label: t('stats.creditsUsed'), value: formatNumber(stats.usage.totalCreditsUsed), icon: BarChart3, color: 'text-pink-400', bg: 'bg-pink-400/10' },
                ].map((stat, i) => (
                    <Card key={i} className="p-6 flex items-center gap-4 hover:bg-white/[0.02] transition-colors">
                        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", stat.bg, stat.color)}>
                            <stat.icon size={24} />
                        </div>
                        <div>
                            <div className="text-2xl font-bold font-display">{stat.value}</div>
                            <div className="text-sm text-muted-foreground font-medium">{stat.label}</div>
                            {stat.meta && (
                                <div className="text-xs text-muted-foreground mt-1">{stat.meta}</div>
                            )}
                        </div>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Usage Breakdown */}
                <Card className="p-6 space-y-6">
                    <h3 className="text-xl font-bold flex items-center gap-2">
                        <BarChart3 size={20} className="text-primary" />
                        {t('usage.title')}
                    </h3>
                    <div className="space-y-4">
                        {usageEntries.map(([action, data]) => {
                            const actionLabel = actionLabels[action] ?? formatAction(action);
                            const actionIcon = actionIcons[action] || '⚡';
                            return (
                                <div key={action} className="group p-3 rounded-xl bg-muted/50 border border-border hover:border-foreground/10 transition-all">
                                    <div className="flex items-center justify-between mb-2">
                                        <div className="flex items-center gap-3">
                                            <span className="text-xl">{actionIcon}</span>
                                            <span className="font-medium text-foreground">{actionLabel}</span>
                                        </div>
                                        <span className="text-xs font-bold bg-white/10 px-2 py-1 rounded text-white">
                                            {t('usage.count', { count: data.count })}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-muted-foreground pl-10">
                                        <span>{t('usage.totalConsumption')}</span>
                                        <span className="text-primary font-mono">{t('usage.creditsLabel', { count: data.credits })}</span>
                                    </div>
                                </div>
                            );
                        })}
                        {usageEntries.length === 0 && (
                            <div className="py-8 text-center text-muted-foreground border border-dashed border-white/10 rounded-xl">
                                <p>{t('usage.noActivity')}</p>
                            </div>
                        )}
                    </div>
                </Card>

                {/* Projects Breakdown */}
                <Card className="p-6 space-y-6">
                    <h3 className="text-xl font-bold flex items-center gap-2">
                        <Folder size={20} className="text-secondary" />
                        {t('projectStatus.title')}
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                        {projectEntries.map(([status, count]) => (
                            <div key={status} className="p-4 rounded-xl bg-muted/50 border border-border flex flex-col gap-2">
                                <span className={cn(
                                    "text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded w-fit border",
                                    status === 'COMPLETED' ? "bg-green-500/10 text-green-400 border-green-500/20" :
                                        status === 'PROCESSING' ? "bg-primary/10 text-primary border-primary/20" :
                                            status === 'ERROR' ? "bg-red-500/10 text-red-400 border-red-500/20" :
                                                "bg-muted text-muted-foreground border-border"
                                )}>
                                    {status.replace('_', ' ')}
                                </span>
                                <span className="text-3xl font-display font-bold">{formatNumber(count)}</span>
                                <span className="text-xs text-muted-foreground">{t('stats.projects')}</span>
                            </div>
                        ))}
                    </div>
                    {projectEntries.length === 0 && (
                        <div className="py-8 text-center text-muted-foreground border border-dashed border-white/10 rounded-xl">
                            <p>{t('projectStatus.noProjects')}</p>
                            <Link href="/projects/new" className="text-primary text-sm hover:underline mt-2 inline-block">
                                {t('projectStatus.createBtn')}
                            </Link>
                        </div>
                    )}
                </Card>
            </div>

            <Card className="p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                        <h3 className="text-xl font-bold flex items-center gap-2">
                            <Zap size={20} className="text-primary" />
                            {t('activity.title')}
                        </h3>
                        <p className="text-sm text-muted-foreground">{t('activity.subtitle')}</p>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        {t('activity.limit', { count: recentActivity.length })}
                    </span>
                </div>
                <div className="space-y-3">
                    {recentActivity.map(activity => {
                        const actionLabel = actionLabels[activity.action] ?? formatAction(activity.action);
                        const actionIcon = actionIcons[activity.action] || '⚡';
                        const activityDate = new Date(activity.createdAt);
                        const timeLabel = formatRelativeTime(activity.createdAt);
                        const timeTitle = Number.isNaN(activityDate.getTime()) ? '' : dateTimeFormatter.format(activityDate);

                        return (
                            <div key={activity.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
                                <div className="flex items-start gap-3">
                                    <span className="text-xl">{actionIcon}</span>
                                    <div className="space-y-1">
                                        <div className="font-medium text-foreground">{actionLabel}</div>
                                        {activity.endpoint && (
                                            <div className="text-xs text-muted-foreground">{activity.endpoint}</div>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 text-xs text-muted-foreground">
                                    <span className={cn(
                                        "px-2 py-1 rounded-full border text-xs font-semibold uppercase tracking-wide",
                                        activity.success ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-red-500/30 bg-red-500/10 text-red-400"
                                    )}>
                                        {activity.success ? t('activity.status.success') : t('activity.status.failed')}
                                    </span>
                                    <span title={timeTitle}>{timeLabel}</span>
                                    <span className="text-sm font-semibold text-foreground">{t('activity.creditsLabel', { count: activity.credits })}</span>
                                </div>
                            </div>
                        );
                    })}
                    {recentActivity.length === 0 && (
                        <div className="py-10 text-center text-muted-foreground border border-dashed border-white/10 rounded-xl">
                            <p>{t('activity.empty')}</p>
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
}
