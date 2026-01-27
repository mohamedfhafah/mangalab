'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Button, Card } from '@/components/ui';
import { CharacterList } from '@/components/character-profile';
import { Download, Check, AlertTriangle, Zap, ArrowLeft, FileText, Image as ImageIcon, FolderDown, FileIcon, Users, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations } from 'next-intl';
import { getCreditsPerPage } from '@/lib/billing/pricing';

const logger = createLogger('project-page');

interface Page {
    id: string;
    pageNumber: number;
    originalUrl: string;
    colorizedUrl?: string;
    translatedUrl?: string;
    combinedUrl?: string;
    status: string;
    analysisData?: {
        groundingPipeline?: GroundingPipelineState;
    };
}

interface Project {
    id: string;
    name: string;
    status: string;
    doColorize: boolean;
    doTranslate: boolean;
    colorStyle: string;
    targetLang: string;
    resolution: string;
    totalPages: number;
    processedPages: number;
    createdAt: string;
    pages: Page[];
    aiModel: string;
    seriesId?: string | null;
}

type ViewTab = 'original' | 'colorized' | 'translated' | 'combined';

type GroundingPipelineStatus = 'queued' | 'running' | 'completed' | 'failed' | 'skipped';

type GroundingPipelineState = {
    status: GroundingPipelineStatus;
    attempts?: number;
    lastError?: { message?: string } | null;
    lastRunAt?: string;
    metrics?: {
        panelsTotal?: number;
        appearancesTotal?: number;
        embeddingsTotal?: number;
    };
    timingsMs?: {
        total?: number;
    };
};

export default function ProjectPage() {
    const t = useTranslations('projects.detail');
    const tGlobal = useTranslations('projects.new.settings');
    const params = useParams();
    const router = useRouter();
    const { data: session } = useSession(); // Get user session for credits
    const [project, setProject] = useState<Project | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const [selectedPage, setSelectedPage] = useState<Page | null>(null);
    const [activeTab, setActiveTab] = useState<ViewTab>('original');
    const [error, setError] = useState('');
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState<string>('');
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
    const selectedPageIdRef = useRef<string | null>(null);
    const [showDownloadMenu, setShowDownloadMenu] = useState(false);
    const [loadedThumbnails, setLoadedThumbnails] = useState<Set<string>>(new Set());
    const [sidebarView, setSidebarView] = useState<'pages' | 'characters'>('pages');
    const [isGroundingRetrying, setIsGroundingRetrying] = useState(false);

    // Update ref when selectedPage changes
    useEffect(() => {
        selectedPageIdRef.current = selectedPage?.id || null;
    }, [selectedPage]);

    // Auto-hide toast
    useEffect(() => {
        if (toast) {
            const timer = setTimeout(() => setToast(null), 4000);
            return () => clearTimeout(timer);
        }
    }, [toast]);

    const fetchProject = useCallback(async () => {
        try {
            const res = await fetch(`/api/projects/${params.id}`);
            if (!res.ok) {
                if (res.status === 404) {
                    router.push('/projects');
                    return;
                }
                throw new Error(t('notFound'));
            }
            const data = await res.json();
            setProject(data.project);

            // Set initial page or update selected page
            if (data.project.pages.length > 0) {
                if (!selectedPageIdRef.current) {
                    setSelectedPage(data.project.pages[0]);
                } else {
                    const updated = data.project.pages.find((p: Page) => p.id === selectedPageIdRef.current);
                    if (updated) setSelectedPage(updated);
                }
            }
        } catch {
            setError(t('notFound'));
        } finally {
            setIsLoading(false);
        }
    }, [params.id, router, t]);

    useEffect(() => {
        if (params.id) {
            fetchProject();
        }
    }, [params.id, fetchProject]);

    // Poll for updates when processing OR when there are still processing pages
    useEffect(() => {
        const isStillProcessing = project?.status === 'PROCESSING' ||
            project?.pages?.some(p => p.status === 'PROCESSING');

        if (isStillProcessing) {
            // Poll every 2 seconds for faster image updates
            const interval = setInterval(fetchProject, 2000);
            return () => clearInterval(interval);
        }
    }, [project?.status, project?.pages, fetchProject]);

    // Helper to calculate cost (mirrors backend logic)
    const getEstimatedCost = useCallback(() => {
        if (!project) return 0;

        const creditsPerPage = getCreditsPerPage(project.resolution, project.aiModel);

        // Find pending pages
        const pendingPages = project.pages.filter(p => !['COMPLETED', 'SKIPPED'].includes(p.status)).length;

        return pendingPages * creditsPerPage;
    }, [project]);

    const getGroundingMeta = useCallback((status?: string) => {
        const key = (status ?? 'unknown') as GroundingPipelineStatus | 'unknown';
        const labels: Record<GroundingPipelineStatus | 'unknown', string> = {
            queued: t('grounding.status.queued'),
            running: t('grounding.status.running'),
            completed: t('grounding.status.completed'),
            failed: t('grounding.status.failed'),
            skipped: t('grounding.status.skipped'),
            unknown: t('grounding.status.unknown'),
        };
        const classes: Record<GroundingPipelineStatus | 'unknown', string> = {
            queued: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
            running: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
            completed: 'bg-green-500/20 text-green-300 border-green-500/30',
            failed: 'bg-red-500/20 text-red-300 border-red-500/30',
            skipped: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30',
            unknown: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
        };
        return { key, label: labels[key], className: classes[key] };
    }, [t]);

    const formatTimestamp = (value?: string) => {
        if (!value) return '—';
        return new Date(value).toLocaleString();
    };

    const formatDuration = (ms?: number) => {
        if (!ms && ms !== 0) return '—';
        if (ms < 1000) return `${Math.round(ms)} ms`;
        return `${(ms / 1000).toFixed(1)} s`;
    };

    const selectedGrounding = selectedPage?.analysisData?.groundingPipeline;
    const selectedGroundingMeta = selectedGrounding ? getGroundingMeta(selectedGrounding.status) : null;

    const startProcessing = async () => {
        if (!project) return;

        // UI-Side Credit Check
        if (session?.user) {
            const estimatedCost = getEstimatedCost();
            const userCredits = session.user.credits;
            const isUnlimited = session.user.isUnlimited;

            if (!isUnlimited && userCredits < estimatedCost) {
                const msg = t('insufficientCredits', { required: estimatedCost, available: userCredits });
                setError(msg);
                setToast({
                    message: t('toast.insufficient'),
                    type: 'error'
                });
                return; // Stop execution
            }
        }

        setIsProcessing(true);
        setError('');

        // Fire the processing request (don't await - use fire-and-forget)
        fetch(`/api/projects/${project.id}/process`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
        }).then(async (res) => {
            if (!res.ok) {
                const data = await res.json();
                setError(data.error || 'Processing failed');
            }
            // Final fetch when processing completes
            await fetchProject();
            setIsProcessing(false);
        }).catch((err) => {
            setError(err instanceof Error ? err.message : 'Processing failed');
            setIsProcessing(false);
        });

        // Start polling immediately (don't wait for response)
        // Give server 500ms to mark project as PROCESSING
        setTimeout(fetchProject, 500);
    };

    const retryGrounding = async () => {
        if (!project || !selectedPage) return;
        setIsGroundingRetrying(true);
        try {
            const res = await fetch(`/api/projects/${project.id}/pages/${selectedPage.id}/grounding`, {
                method: 'POST',
            });
            if (!res.ok) {
                throw new Error('Failed to retry grounding');
            }
            setToast({ message: t('grounding.retryQueued'), type: 'info' });
            await fetchProject();
        } catch {
            setToast({ message: t('grounding.retryFailed'), type: 'error' });
        } finally {
            setIsGroundingRetrying(false);
        }
    };

    const getCurrentImageUrl = (): string => {
        if (!selectedPage) return '';

        switch (activeTab) {
            case 'colorized':
                return selectedPage.colorizedUrl || selectedPage.originalUrl;
            case 'translated':
                return selectedPage.translatedUrl || selectedPage.originalUrl;
            case 'combined':
                return selectedPage.combinedUrl || selectedPage.originalUrl;
            default:
                return selectedPage.originalUrl;
        }
    };

    const downloadCurrentPage = () => {
        const url = getCurrentImageUrl();
        if (url) {
            const link = document.createElement('a');
            link.href = url;
            link.download = `page-${selectedPage?.pageNumber}-${activeTab}.png`;
            link.click();
        }
    };

    const handleDownloadAll = async (output: 'zip' | 'pdf', scope: 'all' | 'completed' = 'all') => {
        if (!project) return;
        setShowDownloadMenu(false);
        setIsDownloading(true);
        setDownloadProgress(t('toast.preparing', { format: output.toUpperCase() }));
        setToast({ message: t('toast.preparing', { format: output.toUpperCase() }), type: 'info' });

        try {
            const response = await fetch(`/api/projects/${project.id}/download?output=${output}&scope=${scope}`);

            if (!response.ok) {
                const message = await response.text().catch(() => '');
                throw new Error(message || 'Download failed');
            }

            setDownloadProgress(t('download'));

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;

            const suffix = scope === 'completed' ? '_completed' : '';
            const filename = output === 'pdf'
                ? `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}${suffix}.pdf`
                : `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}${suffix}.zip`;

            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            setToast({ message: t('toast.downloadComplete'), type: 'success' });
        } catch (err) {
            logger.error('Download error', err);
            setToast({ message: err instanceof Error ? err.message : t('toast.downloadFailed'), type: 'error' });
        } finally {
            setIsDownloading(false);
            setDownloadProgress('');
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen pt-24 flex flex-col items-center justify-center gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-muted-foreground font-medium">{t('loading')}</p>
            </div>
        );
    }

    if (error || !project) {
        return (
            <div className="min-h-screen pt-24 px-4 flex items-center justify-center">
                <Card className="p-8 max-w-md w-full text-center space-y-6">
                    <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto border border-red-500/20">
                        <AlertTriangle className="text-red-500 w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-bold">{t('notFound')}</h2>
                    <p className="text-muted-foreground">{t('notFoundDesc')}</p>
                    <Link href="/projects">
                        <Button variant="primary" icon={ArrowLeft}>{t('backToProjects')}</Button>
                    </Link>
                </Card>
            </div>
        );
    }

    const canProcess = project.status === 'DRAFT' && project.pages.some(p => p.status === 'PENDING');
    const canDownload = project.pages.some(p => p.status === 'COMPLETED');
    const showAllDownloads = project.status === 'COMPLETED';

    return (
        <div className="flex flex-col h-[calc(100vh-8rem)] overflow-hidden space-y-6">
            {/* Header */}
            <div className="flex-none flex items-center justify-between w-full max-w-7xl mx-auto shadow-sm tracking-tight px-2">
                <div className="flex items-center gap-6">
                    <Link href="/projects">
                        <Button variant="ghost" className="rounded-full hover:bg-muted border border-border hover:border-foreground/20 transition-all gap-2 px-4 group">
                            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                            {t('back')}
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold font-display leading-tight">{project.name}</h1>
                        <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
                            <span className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider border",
                                project.status === 'COMPLETED' ? "bg-green-500/10 text-green-400 border-green-500/20" :
                                    project.status === 'PROCESSING' ? "bg-primary/10 text-primary border-primary/20 animate-pulse" :
                                        "bg-muted text-muted-foreground border-border"
                            )}>
                                {t(`status.${project.status}`)}
                            </span>
                            <span>{t('pagesCount', { count: project.pages.length })}</span>
                            <span className="w-1 h-1 bg-border rounded-full" />
                            <span>{tGlobal(`styles.${project.colorStyle}.label`)}</span>
                            <span className="w-1 h-1 bg-border rounded-full" />
                            <span>{tGlobal(`resolutions.${project.resolution}.label`)}</span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href={`/projects/${project.id}/editor`}>
                        <Button variant="secondary" className="bg-cyan-500/10 text-cyan-400 border-cyan-500/20 hover:bg-cyan-500/20 hover:text-cyan-300 backdrop-blur-sm" icon={ImageIcon}>
                            {t('editor')}
                        </Button>
                    </Link>

                    {project.status === 'COMPLETED' && (
                        <Link href={`/read/${project.id}`}>
                            <Button variant="secondary" className="bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20 hover:text-violet-300 backdrop-blur-sm">
                                {t('reader')}
                            </Button>
                        </Link>
                    )}

                    {canDownload && (
                        <div className="relative">
                            <Button
                                variant="secondary"
                                onClick={() => !isDownloading && setShowDownloadMenu(!showDownloadMenu)}
                                disabled={isDownloading}
                                isLoading={isDownloading}
                                icon={Download}
                                className="bg-muted/50 text-muted-foreground border-border hover:bg-muted hover:text-foreground backdrop-blur-sm"
                            >
                                {isDownloading ? (downloadProgress || 'Preparing...') : t('download')}
                            </Button>
                            {showDownloadMenu && !isDownloading && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setShowDownloadMenu(false)} />
                                    <div className="absolute right-0 top-full mt-2 w-52 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        {showAllDownloads && (
                                            <>
                                                <button
                                                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border"
                                                    onClick={() => handleDownloadAll('zip', 'all')}
                                                >
                                                    <FolderDown size={16} className="text-primary" />
                                                    {t('archiveZip')}
                                                </button>
                                                <button
                                                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 text-left text-sm transition-colors border-b border-border"
                                                    onClick={() => handleDownloadAll('pdf', 'all')}
                                                >
                                                    <FileIcon size={16} className="text-secondary" />
                                                    {t('documentPdf')}
                                                </button>
                                            </>
                                        )}
                                        <button
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border"
                                            onClick={() => handleDownloadAll('zip', 'completed')}
                                        >
                                            <FolderDown size={16} className="text-primary" />
                                            {t('archiveZipCompleted')}
                                        </button>
                                        <button
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 text-left text-sm transition-colors"
                                            onClick={() => handleDownloadAll('pdf', 'completed')}
                                        >
                                            <FileIcon size={16} className="text-secondary" />
                                            {t('documentPdfCompleted')}
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    <Button
                        variant={project.status === 'COMPLETED' ? "outline" : "cosmic"}
                        onClick={startProcessing}
                        disabled={!canProcess || isProcessing || project.status === 'COMPLETED'}
                        isLoading={isProcessing || project.status === 'PROCESSING'}
                        className={cn(
                            project.status === 'COMPLETED'
                                ? "bg-green-500/10 border-green-500/20 text-green-400 cursor-default hover:bg-green-500/10 hover:text-green-400"
                                : ""
                        )}
                    >
                        {project.status === 'PROCESSING'
                            ? t('processing', { current: project.processedPages, total: project.totalPages })
                            : project.status === 'COMPLETED'
                                ? `✓ ${t('completed')}`
                                : t('startProcessing')}
                    </Button>
                </div>
            </div>

            {/* Error message */}
            {error && (
                <div className="flex-none bg-red-500/10 border-b border-red-500/20 px-6 py-2 text-red-500 text-sm font-medium flex items-center justify-center gap-2">
                    <AlertTriangle size={16} /> {error}
                </div>
            )}

            <div className="flex-1 max-w-7xl mx-auto w-full flex overflow-hidden px-4 md:px-6 pb-6 gap-6">
                {/* Sidebar - Page Thumbnails / Characters */}
                <div className="w-72 bg-card/50 border border-border rounded-2xl overflow-hidden flex flex-col shadow-xl">
                    <div className="p-3 border-b border-white/5 bg-white/5 flex items-center gap-2">
                        <button
                            onClick={() => setSidebarView('pages')}
                            className={cn(
                                "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                                sidebarView === 'pages'
                                    ? "bg-primary/20 text-primary"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <Layers size={14} />
                            {t('tabs.pages')}
                        </button>
                        <button
                            onClick={() => setSidebarView('characters')}
                            className={cn(
                                "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                                sidebarView === 'characters'
                                    ? "bg-primary/20 text-primary"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <Users size={14} />
                            {t('tabs.characters')}
                        </button>
                    </div>

                    {sidebarView === 'pages' && (
                        <div className="overflow-y-auto custom-scrollbar p-3 space-y-3 flex-1">
                            {project.pages.map((page) => {
                                const groundingState = page.analysisData?.groundingPipeline;
                                const groundingMeta = groundingState ? getGroundingMeta(groundingState.status) : null;

                                return (
                                    <div
                                        key={page.id}
                                        className={cn(
                                            "group relative aspect-[2/3] rounded-lg overflow-hidden cursor-pointer transition-all duration-200 border-2",
                                            selectedPage?.id === page.id
                                                ? "border-primary ring-2 ring-primary/20 bg-zinc-800 shadow-lg shadow-primary/10"
                                                : "border-transparent hover:border-border/50 bg-card"
                                        )}
                                        onClick={() => {
                                            setSelectedPage(page);
                                            if (page.colorizedUrl) setActiveTab('colorized');
                                            else if (page.combinedUrl) setActiveTab('combined');
                                            else setActiveTab('original');
                                        }}
                                    >
                                        {/* Skeleton loader - only show until THIS specific image URL loads */}
                                        {!loadedThumbnails.has(page.colorizedUrl || page.originalUrl) && (
                                            <div className="absolute inset-0 bg-muted animate-pulse" />
                                        )}
                                        {/* Optimized thumbnail - key changes when URL changes to force reload */}
                                        <img
                                            key={`${page.id}-${page.colorizedUrl || 'original'}`}
                                            src={page.colorizedUrl || page.originalUrl}
                                            alt={`Page ${page.pageNumber}`}
                                            loading="lazy"
                                            decoding="async"
                                            onLoad={() => setLoadedThumbnails(prev => new Set([...prev, page.colorizedUrl || page.originalUrl]))}
                                            className={cn(
                                                "w-full h-full object-cover transition-all duration-300",
                                                loadedThumbnails.has(page.colorizedUrl || page.originalUrl)
                                                    ? "opacity-100 group-hover:scale-105"
                                                    : "opacity-0"
                                            )}
                                            // CSS will resize, browser loads at display size
                                            sizes="150px"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60" />
                                        <div className="absolute bottom-2 left-2 right-2 flex justify-between items-end gap-2">
                                            <span className="font-mono text-xs font-bold text-white bg-black/50 px-1.5 py-0.5 rounded backdrop-blur-sm">
                                                {page.pageNumber}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                {groundingMeta && (
                                                    <span
                                                        className={cn(
                                                            "text-[9px] px-1.5 py-0.5 rounded-full border font-semibold",
                                                            groundingMeta.className
                                                        )}
                                                        title={`${t('grounding.label')}: ${groundingMeta.label}`}
                                                    >
                                                        G
                                                    </span>
                                                )}
                                                <span className="text-[10px]">
                                                    {page.status === 'PENDING' ? '⏳' :
                                                        page.status === 'COMPLETED' ? '✅' :
                                                            page.status === 'PROCESSING' ? '⚡' : '❌'}
                                                </span>
                                            </div>
                                        </div>
                                        {selectedPage?.id === page.id && (
                                            <div className="absolute inset-0 border-2 border-primary rounded-lg pointer-events-none" />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {sidebarView === 'characters' && (
                        <div className="overflow-y-auto custom-scrollbar p-3 flex-1">
                            <CharacterList
                                projectId={project.id}
                                seriesId={project.seriesId}
                                hasColoredPages={project.pages.some(p => p.colorizedUrl)}
                                onRecolorize={async () => {
                                    // Re-process all pages with updated character profiles
                                    setIsProcessing(true);
                                    try {
                                        for (const page of project.pages.filter(p => p.colorizedUrl)) {
                                            await fetch(`/api/projects/${project.id}/pages/${page.id}/process`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ actions: { colorize: true } }),
                                            });
                                        }
                                        setToast({ message: t('recolorizing'), type: 'info' });
                                        fetchProject();
                                    } catch {
                                        setToast({ message: t('toast.recolorFailed'), type: 'error' });
                                    } finally {
                                        setIsProcessing(false);
                                    }
                                }}
                            />
                        </div>
                    )}
                </div>

                {/* Main Preview */}
                <div className="flex-1 bg-muted/30 rounded-2xl border border-border flex flex-col relative overflow-hidden shadow-2xl backdrop-blur-sm">
                    {selectedPage ? (
                        <>
                            <div className="absolute top-6 left-1/2 -translate-x-1/2 z-10 bg-background/80 backdrop-blur-md rounded-full px-2 py-1.5 border border-border shadow-xl flex items-center gap-1">
                                <button
                                    className={cn(
                                        "px-4 py-1.5 rounded-full text-xs font-medium transition-all",
                                        activeTab === 'original'
                                            ? "bg-white text-black shadow-sm"
                                            : "text-muted-foreground hover:text-white"
                                    )}
                                    onClick={() => setActiveTab('original')}
                                >
                                    {t('tabs.original')}
                                </button>
                                {project?.doColorize && !project?.doTranslate && (
                                    <button
                                        className={cn(
                                            "px-4 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-2",
                                            activeTab === 'colorized'
                                                ? "bg-primary text-white shadow-lg shadow-primary/25"
                                                : "text-muted-foreground hover:text-white",
                                            !selectedPage.colorizedUrl && "opacity-50 cursor-not-allowed"
                                        )}
                                        onClick={() => setActiveTab('colorized')}
                                        disabled={!selectedPage.colorizedUrl}
                                    >
                                        {t('tabs.colorized')}
                                    </button>
                                )}
                                {project?.doTranslate && !project?.doColorize && (
                                    <button
                                        className={cn(
                                            "px-4 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-2",
                                            activeTab === 'translated'
                                                ? "bg-secondary text-black shadow-lg shadow-secondary/25"
                                                : "text-muted-foreground hover:text-white",
                                            !selectedPage.translatedUrl && "opacity-50 cursor-not-allowed"
                                        )}
                                        onClick={() => setActiveTab('translated')}
                                        disabled={!selectedPage.translatedUrl}
                                    >
                                        {t('tabs.translated')}
                                    </button>
                                )}
                                {project?.doColorize && project?.doTranslate && (
                                    <button
                                        className={cn(
                                            "px-4 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-2",
                                            activeTab === 'combined'
                                                ? "bg-gradient-to-r from-primary to-secondary text-white shadow-lg"
                                                : "text-muted-foreground hover:text-white",
                                            !selectedPage.combinedUrl && "opacity-50 cursor-not-allowed"
                                        )}
                                        onClick={() => setActiveTab('combined')}
                                        disabled={!selectedPage.combinedUrl}
                                    >
                                        {t('tabs.combined')}
                                    </button>
                                )}
                                <div className="w-px h-4 bg-white/10 mx-1" />
                                <button
                                    onClick={downloadCurrentPage}
                                    className="p-1.5 rounded-full hover:bg-white/10 text-muted-foreground hover:text-white transition-colors"
                                    title={t('download')}
                                >
                                    <Download size={14} />
                                </button>
                            </div>

                            {selectedGrounding && selectedGroundingMeta && (
                                <div className="absolute top-6 left-6 z-10 bg-background/80 backdrop-blur-md rounded-2xl px-4 py-3 border border-border shadow-xl min-w-[220px]">
                                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        <span>{t('grounding.label')}</span>
                                        <span className={cn("text-[10px] px-2 py-0.5 rounded-full border font-semibold", selectedGroundingMeta.className)}>
                                            {selectedGroundingMeta.label}
                                        </span>
                                    </div>
                                    <div className="mt-2 text-xs text-muted-foreground space-y-1">
                                        <div className="flex justify-between gap-3">
                                            <span>{t('grounding.lastRun')}</span>
                                            <span className="text-foreground/80">{formatTimestamp(selectedGrounding.lastRunAt)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span>{t('grounding.totalTime')}</span>
                                            <span className="text-foreground/80">{formatDuration(selectedGrounding.timingsMs?.total)}</span>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <span>{t('grounding.items')}</span>
                                            <span className="text-foreground/80">
                                                {selectedGrounding.metrics?.panelsTotal ?? 0}P / {selectedGrounding.metrics?.appearancesTotal ?? 0}A
                                            </span>
                                        </div>
                                        {selectedGrounding.lastError?.message && (
                                            <div className="pt-1 text-red-400">
                                                {t('grounding.lastError')}: {selectedGrounding.lastError.message}
                                            </div>
                                        )}
                                    </div>
                                    {selectedGrounding.status === 'failed' && (
                                        <div className="mt-2">
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={retryGrounding}
                                                disabled={isGroundingRetrying}
                                            >
                                                {isGroundingRetrying ? t('grounding.retrying') : t('grounding.retry')}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex-1 flex items-center justify-center p-8 h-full overflow-hidden bg-[url(/grid.svg)] bg-center bg-repeat opacity-100">
                                <div className="relative max-h-full max-w-full shadow-2xl shadow-black/50 rounded-lg overflow-hidden ring-1 ring-white/10 transition-transform duration-300">
                                    {/* Main preview with loading state */}
                                    <img
                                        key={`${selectedPage.id}-${activeTab}`}
                                        src={getCurrentImageUrl()}
                                        alt={`Page ${selectedPage.pageNumber} - ${activeTab}`}
                                        loading="eager"
                                        decoding="async"
                                        className="max-h-[calc(100vh-16rem)] max-w-full object-contain transition-opacity duration-300"
                                        // Request appropriate size based on screen
                                        sizes="(max-width: 768px) 100vw, 60vw"
                                    />
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-muted-foreground space-y-4">
                            <div className="w-20 h-20 rounded-2xl bg-muted border border-border flex items-center justify-center rotate-3">
                                <FileText size={40} className="opacity-50" />
                            </div>
                            <p>{t('selectPage')}</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Toast Notification */}
            {toast && (
                <div className={cn(
                    "fixed bottom-8 right-8 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-300",
                    toast.type === 'success' ? "bg-green-500/10 border-green-500/20 text-green-400" :
                        toast.type === 'error' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                            "bg-zinc-800 border-zinc-700 text-white"
                )}>
                    {toast.type === 'success' ? <Check size={16} /> : toast.type === 'error' ? <AlertTriangle size={16} /> : <Zap size={16} />}
                    <span className="font-medium text-sm">{toast.message}</span>
                </div>
            )}
        </div>
    );
}
