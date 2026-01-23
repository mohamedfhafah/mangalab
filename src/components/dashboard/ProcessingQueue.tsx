'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui';
import { Loader2, Pause, Play, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

interface ProcessingJob {
    id: string;
    projectId: string;
    projectName: string;
    status: 'QUEUED' | 'RUNNING' | 'PAUSED';
    completedPages: number;
    totalPages: number;
    progress: number;
    etaMinutes: number;
}

export function ProcessingQueue() {
    const t = useTranslations('dashboard.processingQueue');
    const [jobs, setJobs] = useState<ProcessingJob[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;

        const fetchJobs = async () => {
            try {
                const res = await fetch('/api/processing-jobs');
                if (!res.ok) throw new Error('Failed to fetch');
                const data = await res.json();
                if (!cancelled) {
                    setJobs(data.jobs || []);
                    setError('');
                }
            } catch {
                if (!cancelled) setError(t('error'));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchJobs();
        const interval = setInterval(fetchJobs, 5000);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [t]);

    if (isLoading) {
        return (
            <Card className="p-6 flex items-center justify-center gap-3 text-muted-foreground">
                <Loader2 size={18} className="animate-spin" />
                <span className="text-sm">{t('loading')}</span>
            </Card>
        );
    }

    if (error) {
        return (
            <Card className="p-6 flex items-center gap-3 text-destructive">
                <AlertCircle size={18} />
                <span className="text-sm">{error}</span>
            </Card>
        );
    }

    if (jobs.length === 0) {
        return null; // Don't render section if no active jobs
    }

    const statusIcon = (status: ProcessingJob['status']) => {
        switch (status) {
            case 'RUNNING':
                return <Loader2 size={14} className="animate-spin text-blue-400" />;
            case 'PAUSED':
                return <Pause size={14} className="text-amber-400" />;
            case 'QUEUED':
                return <Play size={14} className="text-muted-foreground" />;
        }
    };

    return (
        <section className="space-y-4">
            <div className="flex items-center gap-3">
                <div className="h-8 w-1.5 rounded-full bg-gradient-to-b from-blue-500 to-cyan-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                <h2 className="text-2xl font-bold tracking-tight text-foreground">{t('title')}</h2>
            </div>

            <div className="grid gap-4">
                {jobs.map((job) => (
                    <Link key={job.id} href={`/projects/${job.projectId}/editor`}>
                        <Card className="p-4 hover:border-primary/30 transition-all cursor-pointer group">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    {statusIcon(job.status)}
                                    <span className="font-medium text-foreground group-hover:text-primary transition-colors truncate max-w-[200px]">
                                        {job.projectName}
                                    </span>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                    {t('eta', { minutes: job.etaMinutes })}
                                </span>
                            </div>

                            <div className="space-y-1.5">
                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                    <div
                                        className={cn(
                                            "h-full rounded-full transition-all duration-500",
                                            job.status === 'PAUSED'
                                                ? "bg-amber-500"
                                                : "bg-gradient-to-r from-blue-500 to-cyan-500"
                                        )}
                                        style={{ width: `${job.progress}%` }}
                                    />
                                </div>
                                <div className="flex justify-between text-xs text-muted-foreground">
                                    <span>{t('pagesProgress', { completed: job.completedPages, total: job.totalPages })}</span>
                                    <span>{job.progress}%</span>
                                </div>
                            </div>
                        </Card>
                    </Link>
                ))}
            </div>
        </section>
    );
}
