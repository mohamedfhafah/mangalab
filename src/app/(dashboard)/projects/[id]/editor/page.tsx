'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button, Card } from '@/components/ui';
import { useSession } from 'next-auth/react';
import { Settings, Check, X, Download, SlidersHorizontal, Languages, Palette, Monitor, Trash2, RefreshCw, Sparkles, Image as ImageIcon, Wand2, Crown, Zap, AlertTriangle, ArrowLeft, ArrowRight, Minus, Plus, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

// Tailwind variant for buttons that act as tabs or tools
const _toolBtnClass = "p-2 rounded-lg transition-all duration-200 hover:bg-white/10 text-muted-foreground hover:text-white";
const _activeToolBtnClass = "bg-primary text-white shadow-lg shadow-primary/20";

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
    colorStyle: string;
    targetLang: string;
    resolution: string;
    totalPages: number;
    processedPages: number;
    pages: Page[];
    doColorize?: boolean;
    doTranslate?: boolean;
}

type ViewMode = 'original' | 'colorized' | 'translated' | 'combined' | 'compare';

export default function EditorPage() {
    const params = useParams();
    const router = useRouter();
    const [project, setProject] = useState<Project | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const [selectedPage, setSelectedPage] = useState<Page | null>(null);
    const [viewMode, setViewMode] = useState<ViewMode>('original');
    const [comparePosition, setComparePosition] = useState(50);
    const [zoom, setZoom] = useState(100);
    const [error, setError] = useState('');
    const [showOptions, setShowOptions] = useState(false);
    const compareRef = useRef<HTMLDivElement>(null);

    // Pro State & UI Feedback
    const { data: session } = useSession();
    const userPlan = session?.user?.plan || 'FREE';
    const [showUpgradeModal, setShowUpgradeModal] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [_downloadProgress, setDownloadProgress] = useState<string>('');
    const [showDownloadMenu, setShowDownloadMenu] = useState(false);
    const [loadedThumbnails, setLoadedThumbnails] = useState<Set<string>>(new Set());
    const [mainImageLoaded, setMainImageLoaded] = useState(false);

    // Auto-hide toast
    useEffect(() => {
        if (toast) {
            const timer = setTimeout(() => setToast(null), 3000);
            return () => clearTimeout(timer);
        }
    }, [toast]);

    // Modal Interaction State
    const [activeModal, setActiveModal] = useState<'magic' | 'style' | 'translate' | 'delete' | 'upload' | null>(null);
    const [magicPrompt, setMagicPrompt] = useState('');
    const [tempStyle, setTempStyle] = useState<string>('ANIME');
    const [targetLang, setTargetLang] = useState<string>('en'); // Default target lang local state

    const selectedPageIdRef = useRef<string | null>(null);

    // Update ref when selectedPage changes
    useEffect(() => {
        selectedPageIdRef.current = selectedPage?.id || null;
    }, [selectedPage]);

    // Reset image loading state when page or view changes
    useEffect(() => {
        setMainImageLoaded(false);
    }, [selectedPage?.id, viewMode]);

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

            // Handle initial load or update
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
        if (params.id) fetchProject();
    }, [params.id, fetchProject]);

    useEffect(() => {
        if (project?.status === 'PROCESSING') {
            const interval = setInterval(fetchProject, 2000);
            return () => clearInterval(interval);
        }
    }, [project?.status, fetchProject]);

    const startProcessing = async () => {
        if (!project) return;
        setIsProcessing(true);
        setError('');
        try {
            const res = await fetch(`/api/projects/${project.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to start processing');
            }
            await fetchProject();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Processing failed');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleCompareMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!compareRef.current) return;
        const rect = compareRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const percent = (x / rect.width) * 100;
        setComparePosition(Math.min(100, Math.max(0, percent)));
    };

    const getCurrentImage = (): string => {
        if (!selectedPage) return '';
        if (selectedPage.combinedUrl && (viewMode === 'colorized' || viewMode === 'translated' || viewMode === 'combined')) {
            return selectedPage.combinedUrl;
        }
        switch (viewMode) {
            case 'colorized': return selectedPage.colorizedUrl || selectedPage.originalUrl;
            case 'translated': return selectedPage.translatedUrl || selectedPage.originalUrl;
            case 'combined': return selectedPage.combinedUrl || selectedPage.originalUrl;
            default: return selectedPage.originalUrl;
        }
    };

    const checkProAccess = (_feature: string) => {
        if (userPlan !== 'PRO_PLUS') {
            setShowUpgradeModal(true);
            return false;
        }
        return true;
    };

    const handleDownload = async (output: 'zip' | 'pdf') => {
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

    const handleDeletePage = async () => {
        if (!selectedPage || !project) return;
        if (!checkProAccess('delete')) return;

        if (!confirm('Are you sure you want to delete this page? This cannot be undone.')) return;

        setIsProcessing(true);
        setToast({ message: 'Deleting page...', type: 'info' });

        try {
            const res = await fetch(`/api/projects/${project.id}/pages/${selectedPage.id}`, {
                method: 'DELETE',
            });
            if (!res.ok) throw new Error('Failed to delete page');

            await fetchProject();
            setActiveModal(null);
            setToast({ message: 'Page deleted', type: 'success' });

            const _deletedIdx = project.pages.findIndex(p => p.id === selectedPage.id);
            if (project.pages.length > 1) {
                setSelectedPage(null);
                selectedPageIdRef.current = null;
            }
        } catch {
            setError('Failed to delete page');
            setToast({ message: 'Failed to delete page', type: 'error' });
        } finally {
            setIsProcessing(false);
        }
    };

    const handleRegeneratePage = async (withMagic = false, withStyle = false, actionsOverride?: { colorize?: boolean; translate?: boolean }, overrideLang?: string) => {
        if (!selectedPage || !project) return;
        if (!checkProAccess('regenerate')) return;

        setIsProcessing(true);
        setActiveModal(null);
        setToast({ message: 'Starting processing...', type: 'info' });

        // Optimistic Update
        const optimisticPages = project.pages.map(p =>
            p.id === selectedPage.id ? { ...p, status: 'PROCESSING' } : p
        );
        setProject({ ...project, pages: optimisticPages });
        setSelectedPage({ ...selectedPage, status: 'PROCESSING' });

        try {
            const body: {
                prompt?: string;
                style?: string;
                targetLang?: string;
                actions?: { colorize?: boolean; translate?: boolean };
            } = {};
            if (withMagic && magicPrompt) body.prompt = magicPrompt;
            if (withStyle && tempStyle) body.style = tempStyle;
            if (overrideLang) body.targetLang = overrideLang;
            if (actionsOverride) body.actions = actionsOverride;

            const res = await fetch(`/api/projects/${project.id}/pages/${selectedPage.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            if (!res.ok) throw new Error('Failed to regenerate page');

            setToast({ message: 'Processing started', type: 'success' });
            await fetchProject();
        } catch {
            setError('Failed to regenerate page');
            setToast({ message: 'Regeneration failed', type: 'error' });
            await fetchProject();
        } finally {
            setIsProcessing(false);
        }
    };

    const handleContextualAction = (action: 'colorize' | 'translate') => {
        if (!project || !selectedPage) return;

        if (action === 'translate') {
            if (checkProAccess('translate')) setActiveModal('translate');
        } else {
            handleRegeneratePage(false, false, {
                colorize: true,
                translate: false
            });
        }
    };

    const downloadSinglePage = () => {
        if (!selectedPage || !project) return;
        const url = getCurrentImage();
        const link = document.createElement('a');
        link.href = url;
        link.download = `${project.name}-page-${selectedPage.pageNumber}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        if (!project || !selectedPage) return;
        const idx = project.pages.findIndex(p => p.id === selectedPage.id);
        if (e.key === 'ArrowLeft' && idx > 0) {
            setSelectedPage(project.pages[idx - 1]);
        } else if (e.key === 'ArrowRight' && idx < project.pages.length - 1) {
            setSelectedPage(project.pages[idx + 1]);
        }
    }, [project, selectedPage]);

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-muted-foreground font-medium">Chargement de l'éditeur...</p>
            </div>
        );
    }

    if (!project) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4">
                <div className="text-center space-y-4">
                    <h2 className="text-2xl font-bold">Projet introuvable</h2>
                    <Link href="/projects"><Button>Retour</Button></Link>
                </div>
            </div>
        );
    }

    const _progress = project.totalPages > 0 ? (project.processedPages / project.totalPages) * 100 : 0;
    const canProcess = project.status === 'DRAFT' && project.pages.some(p => p.status === 'PENDING');

    return (
        <div className="h-[calc(100vh-8rem)] w-full flex flex-col bg-transparent overflow-hidden relative space-y-6">
            {/* Header */}
            <header className="flex-none h-16 flex items-center justify-between z-20 w-full max-w-7xl mx-auto px-2">
                <div className="flex items-center gap-4 flex-1 min-w-0 mr-4">
                    <Link href={`/projects/${project.id}`}>
                        <Button variant="ghost" className="rounded-full hover:bg-muted border border-border hover:border-border/80 transition-all gap-2 px-4 group text-sm flex-shrink-0">
                            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                            Back to Project
                        </Button>
                    </Link>

                    <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-3">
                            <h1 className="text-lg font-bold leading-tight truncate text-foreground">{project.name}</h1>
                            <span className={cn(
                                "text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded flex-shrink-0",
                                project.status === 'COMPLETED' ? "bg-green-500/10 text-green-500" :
                                    project.status === 'PROCESSING' ? "bg-primary/10 text-primary animate-pulse" : "bg-muted text-muted-foreground"
                            )}>
                                {project.status}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 relative flex-shrink-0">
                    <Button variant="ghost" onClick={() => setShowOptions(!showOptions)} className={cn("gap-2", showOptions && "bg-muted text-foreground")}>
                        <Settings size={18} /> <span className="hidden sm:inline">Options</span>
                    </Button>

                    {showOptions && (
                        <div className="absolute right-0 top-full mt-2 w-72 bg-card/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200 p-1">
                            <div className="flex items-center justify-between px-3 py-2 border-b border-border/50">
                                <h3 className="font-semibold text-xs text-muted-foreground uppercase tracking-wider">Page Options</h3>
                                <button onClick={() => setShowOptions(false)} className="text-muted-foreground hover:text-foreground transition-colors"><X size={14} /></button>
                            </div>

                            <div className="p-2 space-y-1">
                                <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 py-1 mb-1 flex items-center justify-between">
                                    <span>AI Tools</span>
                                    <span className="bg-gradient-to-r from-purple-500 to-cyan-500 text-white text-[9px] px-1.5 py-0.5 rounded font-bold shadow-sm">PRO+</span>
                                </div>

                                <div className="grid grid-cols-2 gap-1 mb-2">
                                    <button className="flex flex-col items-center justify-center gap-1.5 p-2 rounded-lg bg-muted/50 hover:bg-purple-500/20 hover:text-purple-600 dark:hover:text-purple-300 transition-all border border-border hover:border-purple-500/30 group text-foreground" onClick={() => { if (checkProAccess('magic')) setActiveModal('magic'); }}>
                                        <Sparkles size={16} className="text-purple-500 dark:text-purple-400 group-hover:scale-110 transition-transform" />
                                        <span className="text-xs font-medium">Magic Fix</span>
                                    </button>
                                    <button className="flex flex-col items-center justify-center gap-1.5 p-2 rounded-lg bg-muted/50 hover:bg-cyan-500/20 hover:text-cyan-600 dark:hover:text-cyan-300 transition-all border border-border hover:border-cyan-500/30 group text-foreground" onClick={() => { if (checkProAccess('style')) setActiveModal('style'); }}>
                                        <Palette size={16} className="text-cyan-500 dark:text-cyan-400 group-hover:scale-110 transition-transform" />
                                        <span className="text-xs font-medium">Restyle</span>
                                    </button>
                                </div>

                                <button className="w-full flex items-center justify-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors text-sm group text-foreground" onClick={() => handleRegeneratePage(false, false)}>
                                    <div className="p-1.5 rounded-md bg-muted group-hover:bg-muted/80 transition-colors text-muted-foreground group-hover:text-foreground">
                                        <RefreshCw size={14} />
                                    </div>
                                    <span>Regenerate Page</span>
                                </button>

                                {(project.doColorize && !project.doTranslate) && (
                                    <button className="w-full flex items-center justify-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors text-sm group text-foreground" onClick={() => handleContextualAction('translate')}>
                                        <div className="p-1.5 rounded-md bg-muted group-hover:bg-muted/80 transition-colors text-muted-foreground group-hover:text-foreground">
                                            <Languages size={14} />
                                        </div>
                                        <span>Translate Page</span>
                                    </button>
                                )}
                                {(!project.doColorize && project.doTranslate) && (
                                    <button className="w-full flex items-center justify-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors text-sm group text-foreground" onClick={() => handleContextualAction('colorize')}>
                                        <div className="p-1.5 rounded-md bg-muted group-hover:bg-muted/80 transition-colors text-muted-foreground group-hover:text-foreground">
                                            <Palette size={14} />
                                        </div>
                                        <span>Colorize Page</span>
                                    </button>
                                )}

                                <div className="h-px bg-border/50 my-1" />

                                <button className="w-full flex items-center justify-start gap-3 p-2 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors text-sm group" onClick={handleDeletePage}>
                                    <div className="p-1.5 rounded-md bg-red-500/10 group-hover:bg-red-500/20 transition-colors">
                                        <Trash2 size={14} />
                                    </div>
                                    <span>Delete Page</span>
                                </button>
                            </div>
                            <div className="bg-muted/30 p-3 space-y-2 border-t border-border/50">
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5"><Palette size={12} /> Style</span>
                                    <span className="text-foreground font-medium">{project.colorStyle}</span>
                                </div>
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5"><Languages size={12} /> Target</span>
                                    <span className="text-foreground font-medium">{project.targetLang}</span>
                                </div>
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5"><Monitor size={12} /> Res</span>
                                    <span className="text-foreground font-medium">{project.resolution}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {project.status === 'COMPLETED' && (
                        <div className="relative">
                            <Button variant="secondary" onClick={() => !isDownloading && setShowDownloadMenu(!showDownloadMenu)} isLoading={isDownloading} icon={Download} className="bg-muted text-muted-foreground border-border hover:bg-muted/80 hover:text-foreground backdrop-blur-sm">
                                {isDownloading ? '' : 'Download'}
                            </Button>
                            {showDownloadMenu && !isDownloading && (
                                <>
                                    <div className="fixed inset-0 z-30" onClick={() => setShowDownloadMenu(false)} />
                                    <div className="absolute right-0 top-full mt-2 w-48 bg-card border border-border rounded-xl shadow-xl z-40 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border/50 text-foreground" onClick={() => handleDownload('zip')}>
                                            ZIP Archive
                                        </button>
                                        <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors text-foreground" onClick={() => handleDownload('pdf')}>
                                            PDF Document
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
                                ? "bg-green-500/10 border-green-500/20 text-green-500 cursor-default hover:bg-green-500/10 hover:text-green-500"
                                : ""
                        )}
                    >
                        {project.status === 'PROCESSING' ? 'Processing...' : project.status === 'COMPLETED' ? '✓ Completed' : 'Start Processing'}
                    </Button>
                </div>
            </header >

            {/* Error Banner */}
            {error && <div className="bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 px-4 py-2 text-sm text-center font-medium max-w-7xl mx-auto">{error}</div>}

            <div className="flex-1 w-full max-w-7xl mx-auto flex overflow-hidden rounded-2xl border border-border shadow-2xl bg-card/50 backdrop-blur-sm">
                {/* Sidebar */}
                <aside className="w-64 bg-card/50 border-r border-border flex flex-col overflow-hidden hidden md:flex">
                    <div className="p-4 border-b border-border">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pages ({project.pages.length})</span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                        {project.pages.map((page) => (
                            <div
                                key={page.id}
                                className={cn(
                                    "flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-all hover:bg-muted/50 border border-transparent",
                                    selectedPage?.id === page.id ? "bg-muted border-primary shadow-sm" : "",
                                    page.status === 'PROCESSING' && "animate-pulse"
                                )}
                                onClick={() => setSelectedPage(page)}
                            >
                                <div className="h-12 w-8 bg-muted rounded overflow-hidden relative flex-shrink-0">
                                    {/* Skeleton */}
                                    {!loadedThumbnails.has(page.id) && (
                                        <div className="absolute inset-0 bg-muted animate-pulse" />
                                    )}
                                    <img
                                        src={page.combinedUrl || page.colorizedUrl || page.originalUrl}
                                        loading="lazy"
                                        decoding="async"
                                        onLoad={() => setLoadedThumbnails(prev => new Set([...prev, page.id]))}
                                        className={cn(
                                            "h-full w-full object-cover transition-opacity duration-300",
                                            loadedThumbnails.has(page.id) ? "opacity-100" : "opacity-0"
                                        )}
                                        alt=""
                                    />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-sm font-medium text-foreground">Page {page.pageNumber}</span>
                                        <span className="text-[10px]">
                                            {page.status === 'PENDING' ? '⏳' : page.status === 'PROCESSING' ? '⚡' : page.status === 'COMPLETED' ? '✅' : '❌'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>

                {/* Canvas */}
                <main className="flex-1 bg-background/50 flex flex-col relative overflow-hidden">
                    {/* View Controls (Bottom Floating Bar) */}
                    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-card/90 backdrop-blur-md p-1.5 rounded-2xl border border-border z-30 shadow-2xl transition-all duration-300">
                        <div className="flex gap-1 bg-muted/50 p-1 rounded-xl">
                            {(['original', 'colorized', 'compare'] as ViewMode[]).map(mode => (
                                <button
                                    key={mode}
                                    className={cn(
                                        "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                                        viewMode === mode ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-background/50",
                                        mode !== 'original' && !selectedPage?.colorizedUrl && !selectedPage?.combinedUrl && "opacity-50 cursor-not-allowed"
                                    )}
                                    onClick={() => setViewMode(mode)}
                                    disabled={mode !== 'original' && !selectedPage?.colorizedUrl && !selectedPage?.combinedUrl}
                                >
                                    {mode.charAt(0).toUpperCase() + mode.slice(1)}
                                </button>
                            ))}
                        </div>
                        <div className="w-px h-6 bg-border mx-2" />
                        <div className="flex items-center gap-1">
                            <button onClick={() => setZoom(z => Math.max(25, z - 25))} className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground"><Minus size={14} /></button>
                            <span className="text-xs font-mono min-w-[3ch] text-center text-foreground">{zoom}%</span>
                            <button onClick={() => setZoom(z => Math.min(200, z + 25))} className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground"><Plus size={14} /></button>
                            <button onClick={() => setZoom(100)} className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground ml-1" title="Reset Zoom"><RotateCcw size={14} /></button>
                        </div>
                        <div className="w-px h-6 bg-border mx-2" />
                        <button onClick={downloadSinglePage} className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground" title="Download Image">
                            <Download size={16} />
                        </button>
                    </div>

                    {/* Image Canvas */}
                    <div className="flex-1 flex items-center justify-center p-8 h-full overflow-auto relative bg-[url(/grid.svg)] bg-center bg-repeat opacity-100">
                        {selectedPage && viewMode === 'compare' && (selectedPage.combinedUrl || selectedPage.colorizedUrl) ? (
                            <div
                                ref={compareRef}
                                className="relative select-none shadow-2xl rounded-lg overflow-hidden ring-1 ring-border group cursor-col-resize"
                                style={{
                                    maxWidth: '100%',
                                    maxHeight: '100%',
                                    transform: `scale(${zoom / 100})`,
                                    transition: 'transform 0.2s cubic-bezier(0.21, 0.6, 0.35, 1)'
                                }}
                                onMouseMove={handleCompareMove}
                            >
                                <img
                                    src={selectedPage.originalUrl}
                                    alt="Original"
                                    loading="eager"
                                    decoding="async"
                                    className="max-w-full max-h-[80vh] object-contain block"
                                    draggable={false}
                                />
                                <span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded backdrop-blur-sm pointer-events-none">Original</span>

                                <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}>
                                    <img
                                        src={selectedPage.combinedUrl || selectedPage.colorizedUrl}
                                        alt="Processed"
                                        loading="eager"
                                        decoding="async"
                                        className="max-w-full max-h-[80vh] object-contain block"
                                        draggable={false}
                                    />
                                    <span className="absolute bottom-2 right-2 bg-primary/80 text-white text-[10px] px-1.5 py-0.5 rounded backdrop-blur-sm pointer-events-none">Processed</span>
                                </div>

                                <div className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.5)] pointer-events-none" style={{ left: `${comparePosition}%` }}>
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 bg-white/20 backdrop-blur-md rounded-full border-2 border-white flex items-center justify-center shadow-lg">
                                        <SlidersHorizontal size={14} className="text-white" />
                                    </div>
                                </div>
                            </div>
                        ) : selectedPage ? (
                            <div
                                className="relative shadow-2xl rounded-lg overflow-hidden ring-1 ring-border transition-transform duration-200"
                                style={{ transform: `scale(${zoom / 100})` }}
                            >
                                {/* Loading skeleton for main image */}
                                {!mainImageLoaded && (
                                    <div className="absolute inset-0 bg-muted animate-pulse flex items-center justify-center min-w-[300px] min-h-[400px]">
                                        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                    </div>
                                )}
                                <img
                                    key={selectedPage.id + viewMode}
                                    src={getCurrentImage()}
                                    alt={`Page ${selectedPage.pageNumber}`}
                                    loading="eager"
                                    decoding="async"
                                    onLoad={() => setMainImageLoaded(true)}
                                    className={cn(
                                        "max-w-full max-h-[80vh] object-contain block transition-opacity duration-300",
                                        mainImageLoaded ? "opacity-100" : "opacity-0"
                                    )}
                                    draggable={false}
                                />
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center text-muted-foreground space-y-4">
                                <div className="w-20 h-20 rounded-2xl bg-muted border border-border flex items-center justify-center">
                                    <ImageIcon size={40} className="opacity-50" />
                                </div>
                                <p>Aucune page sélectionnée</p>
                            </div>
                        )}
                    </div>

                    {/* Floating Page Nav */}
                    <div className="absolute top-1/2 left-4 -translate-y-1/2">
                        <button
                            className="p-3 bg-muted/50 hover:bg-muted/80 backdrop-blur-md rounded-full border border-border text-muted-foreground hover:text-foreground transition-all disabled:opacity-0"
                            onClick={() => {
                                const idx = project.pages.findIndex(p => p.id === selectedPage?.id);
                                if (idx > 0) setSelectedPage(project.pages[idx - 1]);
                            }}
                            disabled={!selectedPage || project.pages.findIndex(p => p.id === selectedPage?.id) === 0}
                        >
                            <ArrowLeft size={20} />
                        </button>
                    </div>
                    <div className="absolute top-1/2 right-4 -translate-y-1/2">
                        <button
                            className="p-3 bg-muted/50 hover:bg-muted/80 backdrop-blur-md rounded-full border border-border text-muted-foreground hover:text-foreground transition-all disabled:opacity-0"
                            onClick={() => {
                                const idx = project.pages.findIndex(p => p.id === selectedPage?.id);
                                if (idx < project.pages.length - 1) setSelectedPage(project.pages[idx + 1]);
                            }}
                            disabled={!selectedPage || project.pages.findIndex(p => p.id === selectedPage?.id) === project.pages.length - 1}
                        >
                            <ArrowRight size={20} />
                        </button>
                    </div>
                </main>
            </div>

            {/* Modals */}
            {
                activeModal === 'magic' && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                        <Card className="w-full max-w-lg p-6 space-y-6 bg-card border-border">
                            <div className="flex justify-between items-start">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-purple-500/20 rounded-lg text-purple-400"><Sparkles size={24} /></div>
                                    <div>
                                        <h3 className="text-xl font-bold">Magic Fix</h3>
                                        <p className="text-sm text-muted-foreground">Describe how AI should fix this page</p>
                                    </div>
                                </div>
                                <button onClick={() => setActiveModal(null)} className="text-muted-foreground hover:text-white"><X size={20} /></button>
                            </div>
                            <textarea
                                value={magicPrompt}
                                onChange={(e) => setMagicPrompt(e.target.value)}
                                className="w-full h-32 bg-muted/50 border border-border rounded-xl p-4 resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 placeholder:text-muted-foreground"
                                placeholder="E.g., 'Make the background darker', 'Fix the text in the top bubble', 'Enhance the contrast'..."
                            />
                            <div className="flex justify-end gap-3 pt-4 border-t border-border">
                                <Button variant="ghost" onClick={() => setActiveModal(null)}>Cancel</Button>
                                <Button variant="cosmic" onClick={() => handleRegeneratePage(true, false)} icon={Wand2}>Applying Magic</Button>
                            </div>
                        </Card>
                    </div>
                )
            }

            {
                activeModal === 'style' && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                        <Card className="w-full max-w-lg p-6 space-y-6 bg-card border-border">
                            <div className="flex justify-between items-center">
                                <h3 className="text-xl font-bold flex items-center gap-2"><Palette className="text-secondary" /> Change Style</h3>
                                <button onClick={() => setActiveModal(null)}><X size={20} /></button>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                {[
                                    { id: 'ANIME', label: 'Anime Vibrant', color: 'bg-pink-500' },
                                    { id: 'REALISTIC', label: 'Cinematic', color: 'bg-blue-500' },
                                    { id: 'SOFT', label: 'Soft Pastel', color: 'bg-green-500' },
                                    { id: 'BW', label: 'B&W Denoise', color: 'bg-zinc-500' },
                                ].map((style) => (
                                    <button
                                        key={style.id}
                                        className={cn(
                                            "p-4 rounded-xl border text-left transition-all",
                                            tempStyle === style.id ? "bg-primary/10 border-primary text-primary" : "bg-muted/50 border-border text-muted-foreground hover:border-foreground/30"
                                        )}
                                        onClick={() => setTempStyle(style.id)}
                                    >
                                        <div className={`w-8 h-8 rounded-full mb-3 ${style.color} opacity-80`} />
                                        <div className="font-bold">{style.label}</div>
                                    </button>
                                ))}
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-border">
                                <Button variant="ghost" onClick={() => setActiveModal(null)}>Cancel</Button>
                                <Button variant="primary" onClick={() => handleRegeneratePage(false, true)}>Apply Style</Button>
                            </div>
                        </Card>
                    </div>
                )
            }

            {
                activeModal === 'translate' && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                        <Card className="w-full max-w-sm p-6 space-y-6 bg-card border-border">
                            <div className="flex justify-between items-center">
                                <h3 className="text-lg font-bold flex items-center gap-2"><Languages className="text-cyan-400" /> Translate Page</h3>
                                <button onClick={() => setActiveModal(null)}><X size={20} /></button>
                            </div>
                            <div className="space-y-4">
                                <label className="text-sm text-muted-foreground uppercase font-bold tracking-wider">Target Language</label>
                                <select
                                    value={targetLang}
                                    onChange={(e) => setTargetLang(e.target.value)}
                                    className="w-full bg-input border border-border rounded-lg p-3 text-foreground focus:outline-none focus:border-primary"
                                >
                                    <option value="en">English (US)</option>
                                    <option value="fr">French</option>
                                    <option value="es">Spanish</option>
                                    <option value="ja">Japanese</option>
                                    <option value="ko">Korean</option>
                                    <option value="zh">Chinese</option>
                                </select>
                            </div>
                            <Button className="w-full" variant="secondary" onClick={() => handleRegeneratePage(false, false, { translate: true, colorize: false }, targetLang)}>
                                Translate Now
                            </Button>
                        </Card>
                    </div>
                )
            }

            {
                showUpgradeModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in zoom-in-95 duration-200">
                        <Card variant="neon" className="w-full max-w-md p-8 text-center space-y-6 relative overflow-hidden">
                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-yellow-400 via-orange-500 to-red-500" />
                            <div className="w-20 h-20 bg-gradient-to-br from-yellow-400 to-orange-600 rounded-full flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(234,179,8,0.4)]">
                                <Crown size={40} className="text-white" />
                            </div>
                            <div>
                                <h2 className="text-3xl font-display font-bold text-white mb-2">Upgrade to Pro+</h2>
                                <p className="text-yellow-200/80">Unlock the full power of MangaLab AI</p>
                            </div>
                            <ul className="text-left space-y-3 bg-white/5 p-6 rounded-2xl border border-white/10">
                                {[
                                    "Magic Fix with Custom Prompts",
                                    "Page-by-page Style Control",
                                    "Separate Translate/Colorize Actions",
                                    "Priority Processing Speed"
                                ].map((feature, i) => (
                                    <li key={i} className="flex items-center gap-3 text-sm">
                                        <div className="p-1 bg-green-500/20 rounded-full text-green-400"><Check size={12} strokeWidth={3} /></div>
                                        <span>{feature}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="grid grid-cols-2 gap-3">
                                <Button variant="ghost" onClick={() => setShowUpgradeModal(false)}>Maybe Later</Button>
                                <Button variant="cosmic" onClick={() => window.open('/pricing', '_blank')} icon={Zap}>Get Pro+</Button>
                            </div>
                        </Card>
                    </div>
                )
            }

            {/* Toast */}
            {
                toast && (
                    <div className={cn(
                        "fixed bottom-8 right-8 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-300",
                        toast.type === 'success' ? "bg-green-500/10 border-green-500/20 text-green-400" :
                            toast.type === 'error' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                                "bg-zinc-800 border-zinc-700 text-white"
                    )}>
                        {toast.type === 'success' ? <Check size={16} /> : toast.type === 'error' ? <AlertTriangle size={16} /> : <Zap size={16} />}
                        <span className="font-medium text-sm">{toast.message}</span>
                    </div>
                )
            }
        </div >
    );
}
