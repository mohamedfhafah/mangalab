'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui';
import { BarChart3, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

interface DayUsage {
    date: string;
    credits: number;
}

interface UsageData {
    days: number;
    usage: DayUsage[];
    totalUsed: number;
}

export function UsageStats() {
    const t = useTranslations('dashboard.usageStats');
    const [data, setData] = useState<UsageData | null>(null);
    const [period, setPeriod] = useState<7 | 30>(7);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        const fetchUsage = async () => {
            setIsLoading(true);
            try {
                const res = await fetch(`/api/user/credits/usage?days=${period}`);
                if (!res.ok) throw new Error('Failed to fetch');
                const result = await res.json();
                if (!cancelled) setData(result);
            } catch {
                if (!cancelled) setData(null);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchUsage();

        return () => {
            cancelled = true;
        };
    }, [period]);

    const maxCredits = data?.usage.reduce((max, d) => Math.max(max, d.credits), 0) || 1;

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    };

    return (
        <section className="space-y-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="h-8 w-1.5 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                    <h2 className="text-2xl font-bold tracking-tight text-foreground">{t('title')}</h2>
                </div>

                <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
                    <button
                        onClick={() => setPeriod(7)}
                        className={cn(
                            "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
                            period === 7
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        {t('last7Days')}
                    </button>
                    <button
                        onClick={() => setPeriod(30)}
                        className={cn(
                            "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
                            period === 30
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        {t('last30Days')}
                    </button>
                </div>
            </div>

            <Card className="p-6">
                {isLoading ? (
                    <div className="h-40 flex items-center justify-center">
                        <div className="h-5 w-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : !data || data.usage.length === 0 ? (
                    <div className="h-40 flex flex-col items-center justify-center text-muted-foreground">
                        <BarChart3 size={32} className="mb-2 opacity-50" />
                        <span className="text-sm">{t('noData')}</span>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {/* Summary */}
                        <div className="flex items-center gap-2 text-sm">
                            <TrendingUp size={16} className="text-emerald-500" />
                            <span className="text-muted-foreground">
                                {t('creditsUsed', { count: data.totalUsed })}
                            </span>
                        </div>

                        {/* Bar Chart */}
                        <div className="flex items-end gap-1 h-32">
                            {data.usage.map((day, idx) => {
                                const height = maxCredits > 0 ? (day.credits / maxCredits) * 100 : 0;
                                const showLabel = period === 7 || idx % 5 === 0 || idx === data.usage.length - 1;

                                return (
                                    <div key={day.date} className="flex-1 flex flex-col items-center gap-1">
                                        <div className="w-full flex-1 flex items-end">
                                            <div
                                                className={cn(
                                                    "w-full rounded-t transition-all duration-300 hover:opacity-80",
                                                    day.credits > 0
                                                        ? "bg-gradient-to-t from-emerald-500 to-teal-400"
                                                        : "bg-muted"
                                                )}
                                                style={{ height: `${Math.max(height, 4)}%` }}
                                                title={`${formatDate(day.date)}: ${day.credits} credits`}
                                            />
                                        </div>
                                        {showLabel && (
                                            <span className="text-[9px] text-muted-foreground whitespace-nowrap">
                                                {formatDate(day.date)}
                                            </span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </Card>
        </section>
    );
}
