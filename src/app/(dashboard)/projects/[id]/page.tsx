'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Button, Card } from '@/components/ui';
import { Download, Check, AlertTriangle, Zap, ArrowLeft, FileText, Image as ImageIcon, FolderDown, FileIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Page {
    id: string;
    pageNumber: number;
    originalUrl: string;
    colorizedUrl?: string;
    translatedUrl?: string;
    combinedUrl?: string;
    status: string;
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
}

type ViewTab = 'original' | 'colorized' | 'translated' | 'combined';

export default function ProjectPage() {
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
                throw new Error('Failed to fetch project');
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
            setError('Failed to load project');
        } finally {
            setIsLoading(false);
        }
    }, [params.id, router]);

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

        let creditsPerPage = 1; // Default FLASH
        if (project.resolution === 'FOUR_K') creditsPerPage = 5;
        else if (project.resolution === 'HD_PLUS') creditsPerPage = 3;
        else if (project.resolution === 'HD' && project.aiModel === 'PRO') creditsPerPage = 2; // HD PRO

        // Find pending pages
        const pendingPages = project.pages.filter(p => !['COMPLETED', 'SKIPPED'].includes(p.status)).length;

        return pendingPages * creditsPerPage;
    }, [project]);

    const startProcessing = async () => {
        if (!project) return;

        // UI-Side Credit Check
        if (session?.user) {
            const estimatedCost = getEstimatedCost();
            const userCredits = session.user.credits;
            const isUnlimited = session.user.isUnlimited;

            if (!isUnlimited && userCredits < estimatedCost) {
                // Show blocking error - nicer than just a failed API call
                setError(`Insufficient credits. You need ${estimatedCost} credits but have ${userCredits}.`);
                setToast({
                    message: 'Insufficient credits! Please upgrade or top up.',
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

    const handleDownloadAll = async (output: 'zip' | 'pdf') => {
        if (!project) return;
        setShowDownloadMenu(false);
        setIsDownloading(true);
        setDownloadProgress(output === 'pdf' ? 'Generating PDF...' : 'Creating ZIP archive...');
        setToast({ message: `Preparing ${output.toUpperCase()} download...`, type: 'info' });

        try {
            const response = await fetch(`/api/projects/${project.id}/download?output=${output}`);

            if (!response.ok) {
                throw new Error('Download failed');
            }

            setDownloadProgress('Downloading...');

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;

            const filename = output === 'pdf'
                ? `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`
                : `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}.zip`;

            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            setToast({ message: 'Download complete!', type: 'success' });
        } catch (err) {
            console.error('Download error:', err);
            setToast({ message: 'Download failed. Please try again.', type: 'error' });
        } finally {
            setIsDownloading(false);
            setDownloadProgress('');
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen pt-24 flex flex-col items-center justify-center gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-muted-foreground font-medium">Chargement du projet...</p>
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
                    <h2 className="text-2xl font-bold">Projet introuvable</h2>
                    <p className="text-muted-foreground">Le projet que vous recherchez n'existe pas ou une erreur est survenue.</p>
                    <Link href="/projects">
                        <Button variant="primary" icon={ArrowLeft}>Retour aux projets</Button>
                    </Link>
                </Card>
            </div>
        );
    }

    const canProcess = project.status === 'DRAFT' && project.pages.some(p => p.status === 'PENDING');

    return (
        <div className="flex flex-col h-[calc(100vh-8rem)] overflow-hidden space-y-6">
            {/* Header */}
            <div className="flex-none flex items-center justify-between w-full max-w-7xl mx-auto shadow-sm tracking-tight px-2">
                <div className="flex items-center gap-6">
                    <Link href="/projects">
                        <Button variant="ghost" className="rounded-full hover:bg-muted border border-border hover:border-foreground/20 transition-all gap-2 px-4 group">
                            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                            Projects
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
                                {project.status}
                            </span>
                            <span>{project.pages.length} pages</span>
                            <span className="w-1 h-1 bg-border rounded-full" />
                            <span>{project.colorStyle}</span>
                            <span className="w-1 h-1 bg-border rounded-full" />
                            <span>{project.resolution}</span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href={`/projects/${project.id}/editor`}>
                        <Button variant="secondary" className="bg-cyan-500/10 text-cyan-400 border-cyan-500/20 hover:bg-cyan-500/20 hover:text-cyan-300 backdrop-blur-sm" icon={ImageIcon}>
                            Editor
                        </Button>
                    </Link>

                    {project.status === 'COMPLETED' && (
                        <Link href={`/read/${project.id}`}>
                            <Button variant="secondary" className="bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20 hover:text-violet-300 backdrop-blur-sm">
                                Book Reader
                            </Button>
                        </Link>
                    )}

                    {project.status === 'COMPLETED' && (
                        <div className="relative">
                            <Button
                                variant="secondary"
                                onClick={() => !isDownloading && setShowDownloadMenu(!showDownloadMenu)}
                                disabled={isDownloading}
                                isLoading={isDownloading}
                                icon={Download}
                                className="bg-muted/50 text-muted-foreground border-border hover:bg-muted hover:text-foreground backdrop-blur-sm"
                            >
                                {isDownloading ? (downloadProgress || 'Preparing...') : 'Download'}
                            </Button>
                            {showDownloadMenu && !isDownloading && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setShowDownloadMenu(false)} />
                                    <div className="absolute right-0 top-full mt-2 w-48 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        <button
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border"
                                            onClick={() => handleDownloadAll('zip')}
                                        >
                                            <FolderDown size={16} className="text-primary" />
                                            Archive ZIP
                                        </button>
                                        <button
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 text-left text-sm transition-colors"
                                            onClick={() => handleDownloadAll('pdf')}
                                        >
                                            <FileIcon size={16} className="text-secondary" />
                                            Document PDF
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
                            ? `Processing... (${project.processedPages}/${project.totalPages})`
                            : project.status === 'COMPLETED'
                                ? '✓ Completed'
                                : 'Start Processing'}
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
                {/* Sidebar - Page Thumbnails */}
                <div className="w-72 bg-card/50 border border-border rounded-2xl overflow-hidden flex flex-col shadow-xl">
                    <div className="p-4 border-b border-white/5 bg-white/5">
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pages ({project.pages.length})</h3>
                    </div>
                    <div className="overflow-y-auto custom-scrollbar p-3 space-y-3 flex-1">
                        {project.pages.map((page) => (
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
                                <div className="absolute bottom-2 left-2 right-2 flex justify-between items-end">
                                    <span className="font-mono text-xs font-bold text-white bg-black/50 px-1.5 py-0.5 rounded backdrop-blur-sm">
                                        {page.pageNumber}
                                    </span>
                                    <span className="text-[10px]">
                                        {page.status === 'PENDING' ? '⏳' :
                                            page.status === 'COMPLETED' ? '✅' :
                                                page.status === 'PROCESSING' ? '⚡' : '❌'}
                                    </span>
                                </div>
                                {selectedPage?.id === page.id && (
                                    <div className="absolute inset-0 border-2 border-primary rounded-lg pointer-events-none" />
                                )}
                            </div>
                        ))}
                    </div>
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
                                    Original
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
                                        Couleur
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
                                        Traduit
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
                                        Final
                                    </button>
                                )}
                                <div className="w-px h-4 bg-white/10 mx-1" />
                                <button
                                    onClick={downloadCurrentPage}
                                    className="p-1.5 rounded-full hover:bg-white/10 text-muted-foreground hover:text-white transition-colors"
                                    title="Télécharger l'image"
                                >
                                    <Download size={14} />
                                </button>
                            </div>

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
                            <p>Sélectionnez une page pour l'afficher</p>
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
