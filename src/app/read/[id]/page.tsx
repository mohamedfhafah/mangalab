'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
    ChevronLeft, Settings, Maximize2, Minimize2,
    BookOpen, Scroll, Image as ImageIcon, X,
    ArrowLeft, ArrowRight, HelpCircle, Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations } from 'next-intl';

const logger = createLogger('read-page');

type ReadingMode = 'book' | 'scroll' | 'single';
type ReadingDirection = 'ltr' | 'rtl';

interface Page {
    id: string;
    pageNumber: number;
    originalUrl: string;
    colorizedUrl?: string;
    translatedUrl?: string;
    combinedUrl?: string;
}

interface Project {
    id: string;
    name: string;
    doColorize: boolean;
    doTranslate: boolean;
    pages: Page[];
}

export default function ReadPage() {
    const t = useTranslations('reader');
    const params = useParams();
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement>(null);

    const [project, setProject] = useState<Project | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [mode, setMode] = useState<ReadingMode>('book');
    const [direction, setDirection] = useState<ReadingDirection>('ltr');
    const [currentPage, setCurrentPage] = useState(0);
    const [showControls, setShowControls] = useState(true);
    const [showSettings, setShowSettings] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Fetch project
    useEffect(() => {
        const fetchProject = async () => {
            try {
                const res = await fetch(`/api/projects/${params.id}`);
                if (res.ok) {
                    const data = await res.json();
                    setProject(data.project);
                }
            } catch (error) {
                logger.error('Failed to fetch project', error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchProject();
    }, [params.id]);

    const getPageUrl = useCallback((page: Page): string => {
        if (!page) return '';
        if (project?.doColorize && project?.doTranslate) {
            return page.combinedUrl || page.originalUrl;
        } else if (project?.doColorize) {
            return page.colorizedUrl || page.originalUrl;
        } else if (project?.doTranslate) {
            return page.translatedUrl || page.originalUrl;
        }
        return page.originalUrl;
    }, [project]);

    // Pages sorting and management
    const pages = project?.pages.sort((a, b) => a.pageNumber - b.pageNumber) || [];
    const totalPages = pages.length;

    // Reset pagination when mode changes
    useEffect(() => {
        setCurrentPage(0);
    }, [mode]);

    // Navigation Logic
    const goToPage = useCallback((index: number) => {
        if (index >= 0 && index < totalPages) {
            setCurrentPage(index);
        }
    }, [totalPages]);

    const handleNext = useCallback(() => {
        const step = mode === 'book' ? 2 : 1;
        const nextIndex = Math.min(currentPage + step, totalPages - 1);
        goToPage(nextIndex);
    }, [currentPage, mode, totalPages, goToPage]);

    const handlePrev = useCallback(() => {
        const step = mode === 'book' ? 2 : 1;
        const prevIndex = Math.max(currentPage - step, 0);
        goToPage(prevIndex);
    }, [currentPage, mode, goToPage]);

    // Keyboard controls
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const isLtr = direction === 'ltr';
            switch (e.key) {
                case 'ArrowRight':
                case ' ':
                    if (isLtr) { handleNext(); } else { handlePrev(); }
                    break;
                case 'ArrowLeft':
                    if (isLtr) { handlePrev(); } else { handleNext(); }
                    break;
                case 'f':
                    toggleFullscreen();
                    break;
                case 'Escape':
                    if (document.fullscreenElement) document.exitFullscreen();
                    setShowSettings(false);
                    break;
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleNext, handlePrev, direction]);

    // Auto-hide controls
    useEffect(() => {
        let timeout: NodeJS.Timeout;
        const onMouseMove = () => {
            setShowControls(true);
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                if (!showSettings) setShowControls(false);
            }, 2500);
        };
        window.addEventListener('mousemove', onMouseMove);
        return () => {
            window.removeEventListener('mousemove', onMouseMove);
            clearTimeout(timeout);
        };
    }, [showSettings]);

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen();
            setIsFullscreen(true);
        } else {
            document.exitFullscreen();
            setIsFullscreen(false);
        }
    };

    if (isLoading) return (
        <div className="min-h-screen bg-black flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-8 h-8 text-zinc-500 animate-spin" />
                <p className="text-zinc-500 text-sm animate-pulse">{t('loading')}</p>
            </div>
        </div>
    );
    if (!project) return null;

    // Determine current background image for ambient effect
    const currentImageUrl = pages[currentPage] ? getPageUrl(pages[currentPage]) : '';

    // Helper to toggle controls on center tap
    function moveByTap() {
        if (!showSettings) {
            setShowControls(!showControls);
        } else {
            setShowSettings(false);
        }
    }

    return (
        <div
            ref={containerRef}
            className={cn(
                "min-h-screen bg-black text-white relative overflow-hidden font-sans",
                mode === 'scroll' && "overflow-y-auto overflow-x-hidden"
            )}
        >
            {/* Ambient Background */}
            <div
                className="fixed inset-0 z-0 opacity-30 blur-[80px] saturate-150 transition-opacity duration-1000 bg-cover bg-center pointer-events-none scale-125"
                style={{ backgroundImage: `url(${currentImageUrl})` }}
            />

            {/* Top Header */}
            <header className={cn(
                "fixed top-0 left-0 right-0 z-[100] p-6 flex justify-between items-center bg-gradient-to-b from-black/40 to-transparent transition-all duration-400 ease-in-out",
                !showControls && "-translate-y-full opacity-0 pointer-events-none"
            )}>
                <div className="flex items-center gap-4 bg-black/40 backdrop-blur-md px-4 py-2 rounded-full border border-white/10">
                    <button
                        className="p-1 rounded-full hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                        onClick={() => router.push(`/projects/${project.id}`)}
                    >
                        <ChevronLeft size={20} />
                    </button>
                    <span className="font-medium text-sm text-white/90">{project.name}</span>
                </div>
            </header>

            {/* Main Content */}
            <div
                className="relative z-10 min-h-screen flex flex-col items-center justify-center perspective-[1500px]"
                onClick={() => moveByTap()}
            >
                {/* Book Mode */}
                {mode === 'book' && (
                    <div className="flex items-center justify-center h-screen w-full p-8 gap-0">
                        {direction === 'ltr' ? (
                            <>
                                {/* Left Page */}
                                <div className="relative transition-transform duration-500 shadow-2xl rounded-sm">
                                    {pages[currentPage] && (
                                        <>
                                            <div className="absolute top-0 bottom-0 w-10 right-0 z-20 pointer-events-none bg-gradient-to-l from-black/40 to-transparent" />
                                            <img src={getPageUrl(pages[currentPage])} className="max-h-[90vh] max-w-[45vw] object-contain block bg-[#111]" alt={`${project.name} page ${currentPage + 1}`} />
                                        </>
                                    )}
                                </div>
                                {/* Right Page */}
                                <div className="relative transition-transform duration-500 shadow-2xl rounded-sm">
                                    {pages[currentPage + 1] && (
                                        <>
                                            <div className="absolute top-0 bottom-0 w-10 left-0 z-20 pointer-events-none bg-gradient-to-r from-black/40 to-transparent" />
                                            <img src={getPageUrl(pages[currentPage + 1])} className="max-h-[90vh] max-w-[45vw] object-contain block bg-[#111]" alt={`${project.name} page ${currentPage + 2}`} />
                                        </>
                                    )}
                                </div>
                            </>
                        ) : (
                            // RTL Mode (Manga Style)
                            <>
                                <div className="relative transition-transform duration-500 shadow-2xl rounded-sm">
                                    {pages[currentPage + 1] && (
                                        <>
                                            <div className="absolute top-0 bottom-0 w-10 right-0 z-20 pointer-events-none bg-gradient-to-l from-black/40 to-transparent" />
                                            <img src={getPageUrl(pages[currentPage + 1])} className="max-h-[90vh] max-w-[45vw] object-contain block bg-[#111]" alt={`${project.name} page ${currentPage + 2}`} />
                                        </>
                                    )}
                                </div>
                                <div className="relative transition-transform duration-500 shadow-2xl rounded-sm">
                                    {pages[currentPage] && (
                                        <>
                                            <div className="absolute top-0 bottom-0 w-10 left-0 z-20 pointer-events-none bg-gradient-to-r from-black/40 to-transparent" />
                                            <img src={getPageUrl(pages[currentPage])} className="max-h-[90vh] max-w-[45vw] object-contain block bg-[#111]" alt={`${project.name} page ${currentPage + 1}`} />
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                )}

                {/* Single Mode */}
                {mode === 'single' && pages[currentPage] && (
                    <div className="flex items-center justify-center h-screen w-full cursor-pointer">
                        <img
                            src={getPageUrl(pages[currentPage])}
                            className="max-h-[95vh] max-w-[95vw] object-contain shadow-2xl rounded scale-100"
                            alt={`${project.name} page ${currentPage + 1}`}
                        />
                    </div>
                )}

                {/* Scroll Mode */}
                {mode === 'scroll' && (
                    <div className="w-full max-w-4xl mx-auto flex flex-col pb-48">
                        {pages.map(page => (
                            <img
                                key={page.id}
                                src={getPageUrl(page)}
                                className="w-full block shadow-lg"
                                alt={`${project.name} page ${page.pageNumber}`}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Invisible Click Zones for Navigation (Book/Single) */}
            {mode !== 'scroll' && (
                <>
                    <div
                        className="fixed top-0 bottom-0 left-0 w-1/4 z-50 cursor-pointer hover:bg-white/5 transition-colors"
                        onClick={(e) => { e.stopPropagation(); if (direction === 'ltr') { handlePrev(); } else { handleNext(); } }}
                    />
                    <div
                        className="fixed top-0 bottom-0 right-0 w-1/4 z-50 cursor-pointer hover:bg-white/5 transition-colors"
                        onClick={(e) => { e.stopPropagation(); if (direction === 'ltr') { handleNext(); } else { handlePrev(); } }}
                    />
                </>
            )}

            {/* Floating Controls Island */}
            <div className={cn(
                "fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-4 transition-all duration-400 ease-in-out",
                !showControls && "translate-y-[150%] opacity-0 pointer-events-none"
            )}>

                {/* Page Indicator Bubble */}
                {mode !== 'scroll' && (
                    <div className="bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-full text-xs text-white/80 border border-white/5 tabular-nums">
                        {t('pageIndicator', { current: currentPage + 1, total: totalPages })}
                    </div>
                )}

                <div className="flex items-center gap-2 bg-[#141414]/80 backdrop-blur-md p-2 rounded-full border border-white/10 shadow-2xl">
                    {/* Mode Switchers */}
                    <button
                        className={cn("w-10 h-10 rounded-full flex items-center justify-center transition-all hover:bg-white/10 hover:text-white hover:scale-105", mode === 'book' ? "bg-white/90 text-black shadow-sm" : "text-white/60")}
                        onClick={() => setMode('book')} title={t('bookMode')}
                    >
                        <BookOpen size={18} />
                    </button>
                    <button
                        className={cn("w-10 h-10 rounded-full flex items-center justify-center transition-all hover:bg-white/10 hover:text-white hover:scale-105", mode === 'single' ? "bg-white/90 text-black shadow-sm" : "text-white/60")}
                        onClick={() => setMode('single')} title={t('singlePage')}
                    >
                        <ImageIcon size={18} />
                    </button>
                    <button
                        className={cn("w-10 h-10 rounded-full flex items-center justify-center transition-all hover:bg-white/10 hover:text-white hover:scale-105", mode === 'scroll' ? "bg-white/90 text-black shadow-sm" : "text-white/60")}
                        onClick={() => setMode('scroll')} title={t('scrollMode')}
                    >
                        <Scroll size={18} />
                    </button>

                    <div className="w-px h-6 bg-white/10 mx-1" />

                    {/* Settings Toggle */}
                    <div className="relative">
                        <button
                            className={cn("w-10 h-10 rounded-full flex items-center justify-center transition-all hover:bg-white/10 hover:text-white hover:scale-105", showSettings ? "bg-white/90 text-black shadow-sm" : "text-white/60")}
                            onClick={() => setShowSettings(!showSettings)}
                        >
                            <Settings size={18} />
                        </button>

                        {/* Settings Popup Menu */}
                        {showSettings && (
                            <div className="absolute bottom-full right-0 mb-4 bg-[#141414]/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 min-w-[220px] shadow-2xl animate-in slide-in-from-bottom-2 duration-200">
                                <div className="text-[10px] uppercase tracking-widest text-white/40 font-semibold mb-3">{t('direction')}</div>
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex bg-white/5 rounded-lg p-0.5">
                                        <div
                                            className={cn("px-3 py-1.5 text-xs rounded-md cursor-pointer transition-all flex items-center gap-1", direction === 'ltr' ? "bg-white/15 text-white font-medium" : "text-white/60 hover:text-white")}
                                            onClick={() => setDirection('ltr')}
                                        >
                                            {t('ltr')} <ArrowRight size={12} />
                                        </div>
                                        <div
                                            className={cn("px-3 py-1.5 text-xs rounded-md cursor-pointer transition-all flex items-center gap-1", direction === 'rtl' ? "bg-white/15 text-white font-medium" : "text-white/60 hover:text-white")}
                                            onClick={() => setDirection('rtl')}
                                        >
                                            <ArrowLeft size={12} /> {t('rtl')}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-[10px] uppercase tracking-widest text-white/40 font-semibold mb-3 mt-4">{t('help')}</div>
                                <div className="flex items-center justify-between text-xs text-zinc-500">
                                    <span>{t('keyboard')}</span>
                                    <HelpCircle size={14} />
                                </div>
                            </div>
                        )}
                    </div>

                    <button
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white/60 transition-all hover:bg-white/10 hover:text-white hover:scale-105"
                        onClick={toggleFullscreen}
                        title={t('fullscreen')}
                    >
                        {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                    </button>

                    <div className="w-px h-6 bg-white/10 mx-1" />

                    <button
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white/60 transition-all hover:bg-white/10 hover:text-white hover:scale-105"
                        onClick={() => router.push(`/projects/${project.id}`)}
                        title={t('exit')}
                    >
                        <X size={18} />
                    </button>
                </div>
            </div>

            {/* Bottom Progress Bar */}
            <div className="fixed bottom-0 left-0 right-0 h-1 bg-white/5 z-[100]">
                <div
                    className="h-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.5)] transition-all duration-300 ease-out"
                    style={{ width: `${((currentPage + 1) / totalPages) * 100}%` }}
                />
            </div>
        </div>
    );
}
