'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Zap, ChevronDown, ChevronRight, FileImage, Clock, TrendingDown, Folder, Image as ImageIcon, CheckCircle,
    XCircle, Loader2, ArrowLeft, Infinity, BarChart3, CreditCard
} from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';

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
    operations: string;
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
    projects: ProjectCredits[];
}

const statusIcons: Record<string, typeof CheckCircle> = {
    COMPLETED: CheckCircle,
    PROCESSING: Loader2,
    FAILED: XCircle,
    PENDING: Clock,
    ANALYZED: CheckCircle,
    SKIPPED: XCircle,
};

const statusColors: Record<string, string> = {
    COMPLETED: 'text-green-500',
    PROCESSING: 'text-yellow-500 animate-spin',
    FAILED: 'text-red-500',
    PENDING: 'text-muted-foreground',
    ANALYZED: 'text-blue-500',
    SKIPPED: 'text-orange-500',
};

export default function CreditsHistoryPage() {
    const [data, setData] = useState<CreditsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());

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
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const formatRelativeDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffDays === 0) return 'Today';
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
        return `${Math.floor(diffDays / 30)} months ago`;
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    <p className="text-muted-foreground">Loading credit history...</p>
                </div>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <XCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
                    <p className="text-foreground font-medium">Failed to load credit history</p>
                    <Button variant="secondary" className="mt-4" onClick={fetchCreditsHistory}>
                        Try Again
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-24 pb-12">
            <div className="container max-w-6xl mx-auto px-4">
                {/* Header */}
                <div className="mb-8">
                    <Link href="/dashboard" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4">
                        <ArrowLeft size={16} />
                        Back to Dashboard
                    </Link>
                    <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2">
                        Credit History
                    </h1>
                    <p className="text-muted-foreground">
                        Detailed breakdown of how your credits have been used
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
                                <p className="text-xs text-muted-foreground">Credits Left</p>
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
                                <p className="text-xs text-muted-foreground">Total Used</p>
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
                                <p className="text-xs text-muted-foreground">Pages Processed</p>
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
                                <p className="text-xs text-muted-foreground">Projects</p>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Monthly Chart */}
                {data.monthlyBreakdown.some(m => m.credits > 0) && (
                    <Card className="p-6 mb-8 bg-card/50 border-border">
                        <div className="flex items-center gap-2 mb-4">
                            <BarChart3 className="w-5 h-5 text-primary" />
                            <h2 className="font-bold text-foreground">Monthly Usage</h2>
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
                                        <span className="text-[10px] text-muted-foreground">{month.month}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                )}

                {/* Projects List */}
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-primary" />
                        Usage by Project
                    </h2>
                    <span className="text-sm text-muted-foreground">
                        {data.projects.length} projects
                    </span>
                </div>

                {data.projects.length === 0 ? (
                    <Card className="p-12 text-center bg-card/50 border-border">
                        <Folder className="w-12 h-12 mx-auto mb-4 text-muted-foreground/30" />
                        <p className="text-foreground font-medium mb-2">No projects yet</p>
                        <p className="text-sm text-muted-foreground mb-4">
                            Start processing manga pages to see your credit usage here
                        </p>
                        <Link href="/projects/new">
                            <Button variant="cosmic">Create Project</Button>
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
                                                    {project.status}
                                                </span>
                                                <span>{project.operations}</span>
                                                <span>{formatRelativeDate(project.updatedAt)}</span>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4">
                                            <div className="text-right">
                                                <p className="text-lg font-bold text-foreground">
                                                    {project.creditsUsed}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase">
                                                    credits used
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-medium text-foreground">
                                                    {project.processedPages}/{project.totalPages}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase">
                                                    pages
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
                                                            <p className="text-muted-foreground text-xs">Resolution</p>
                                                            <p className="font-medium text-foreground">{project.resolution}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">Credits/Page</p>
                                                            <p className="font-medium text-primary">{project.creditsPerPage || 1} credit{(project.creditsPerPage || 1) > 1 ? 's' : ''}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">Color Style</p>
                                                            <p className="font-medium text-foreground">{project.colorStyle}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">Target Language</p>
                                                            <p className="font-medium text-foreground">{project.targetLang.toUpperCase()}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground text-xs">Created</p>
                                                            <p className="font-medium text-foreground">{formatDate(project.createdAt)}</p>
                                                        </div>
                                                    </div>

                                                    {/* Pages Table */}
                                                    <div className="rounded-lg border border-border overflow-hidden">
                                                        <table className="w-full text-sm">
                                                            <thead className="bg-muted/50">
                                                                <tr>
                                                                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Page</th>
                                                                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Status</th>
                                                                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Processed</th>
                                                                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground uppercase">Credits</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-border">
                                                                {project.pages.map((page) => {
                                                                    const PageStatusIcon = statusIcons[page.status] || Clock;
                                                                    return (
                                                                        <tr key={page.id} className="hover:bg-muted/30">
                                                                            <td className="px-4 py-2 text-foreground font-medium">
                                                                                Page {page.pageNumber}
                                                                            </td>
                                                                            <td className="px-4 py-2">
                                                                                <span className="flex items-center gap-1.5">
                                                                                    <PageStatusIcon className={cn("w-3 h-3", statusColors[page.status])} />
                                                                                    <span className="text-muted-foreground">{page.status}</span>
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
                                                                View Project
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
                            <h3 className="font-bold text-foreground mb-1">Need More Credits?</h3>
                            <p className="text-sm text-muted-foreground">
                                Upgrade your plan or purchase credit packs for more processing power
                            </p>
                        </div>
                        <Link href="/pricing">
                            <Button variant="cosmic">
                                View Pricing
                            </Button>
                        </Link>
                    </div>
                </Card>
            </div>
        </div>
    );
}
