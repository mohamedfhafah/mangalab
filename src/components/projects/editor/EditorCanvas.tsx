'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertCircle,
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Clock,
    History,
    Image as ImageIcon,
    Languages,
    Loader2,
    Maximize2,
    Minimize2,
    Palette,
    Plus,
    RotateCcw,
    SlidersHorizontal,
    Trash2,
    Type,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';
import type { EditorPage, EditorPageRevision, EditorTextLayer, EditorViewMode } from './types';
import { getProcessedImageUrl } from './utils';
import { getQaFlags } from './qa';
import { useTranslations } from 'next-intl';

interface EditorCanvasProps {
    projectId: string;
    projectName: string;
    pages: EditorPage[];
    selectedPage: EditorPage | null;
    onSelectPage: (page: EditorPage) => void;
    isProcessing: boolean;
    onRestoreRevision: (pageId: string, revisionId: string) => void;
    onRefresh?: () => void;
    onToast?: (toast: { message: string; type: 'success' | 'error' | 'info' }) => void;
}

type PanelView = 'versions' | 'qa' | 'text' | null;

type RevisionCompat = EditorPageRevision & {
    type?: string;
    hasColored?: boolean;
    hasTranslated?: boolean;
};

export function EditorCanvas({
    projectId,
    projectName,
    pages,
    selectedPage,
    onSelectPage,
    isProcessing,
    onRestoreRevision,
    onRefresh,
    onToast,
}: EditorCanvasProps) {
    const t = useTranslations('projects.editor.canvas');
    const [zoom, setZoom] = useState(1);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [activePanel, setActivePanel] = useState<PanelView>(null);
    const [viewMode, setViewMode] = useState<EditorViewMode>('colorized');
    const [comparePosition, setComparePosition] = useState(50);
    const [compareTarget, setCompareTarget] = useState<string>('original');
    const [overlayOpacity, setOverlayOpacity] = useState(65);
    const [textLayers, setTextLayers] = useState<EditorTextLayer[]>([]);
    const [activeTextId, setActiveTextId] = useState<string | null>(null);
    const [isSavingText, setIsSavingText] = useState(false);
    const [imageMetrics, setImageMetrics] = useState({
        naturalWidth: 0,
        naturalHeight: 0,
        displayWidth: 0,
        displayHeight: 0,
        scale: 1,
    });
    const containerRef = useRef<HTMLDivElement>(null);
    const compareRef = useRef<HTMLDivElement>(null);
    const imageRef = useRef<HTMLImageElement>(null);
    const dragRef = useRef<{
        id: string;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
        rect: DOMRect;
    } | null>(null);

    const selectedPageId = selectedPage?.id;
    const selectedTextLayers = selectedPage?.analysisData?.textLayers;
    const hasProcessed = Boolean(selectedPage?.combinedUrl || selectedPage?.colorizedUrl || selectedPage?.translatedUrl);
    const processedUrl = selectedPage ? getProcessedImageUrl(selectedPage) : '';
    const revisions = useMemo(
        () => (selectedPage?.analysisData?.revisions || []) as RevisionCompat[],
        [selectedPage?.analysisData?.revisions]
    );
    const currentRevisionId = selectedPage?.analysisData?.currentRevisionId;
    const qaFlags = selectedPage ? getQaFlags(selectedPage) : [];

    const detectionConfidence = selectedPage?.analysisData?.detection?.confidence;
    const colorValidation = selectedPage?.analysisData?.qa?.colorValidation;
    const translation = selectedPage?.analysisData?.qa?.translation;
    const lastCheckedAt = selectedPage?.analysisData?.qa?.lastCheckedAt;
    const processingError = selectedPage?.analysisData?.processingError;

    const detectionConfidenceLabel = typeof detectionConfidence === 'number'
        ? detectionConfidence.toFixed(2)
        : t('qa.status.notRun');
    const colorStatus = colorValidation
        ? (colorValidation.skipped
            ? t('qa.status.skipped')
            : (colorValidation.valid ? t('qa.status.passed') : t('qa.status.issues')))
        : t('qa.status.notRun');
    const colorConfidenceLabel = typeof colorValidation?.confidence === 'number'
        ? `${colorStatus} (${colorValidation.confidence.toFixed(2)})`
        : colorStatus;
    const translationStatus = translation
        ? (translation.skipped
            ? t('qa.status.skipped')
            : (translation.hasText === false ? t('qa.status.textMissing') : t('qa.status.textDetected')))
        : t('qa.status.notRun');
    const translationConfidenceLabel = typeof translation?.confidence === 'number'
        ? `${translationStatus} (${translation.confidence.toFixed(2)})`
        : translationStatus;
    const translationLanguage = translation?.textLanguage ? translation.textLanguage.toUpperCase() : null;

    const viewModes: Array<{ value: EditorViewMode; label: string }> = [
        { value: 'original', label: t('view.original') },
        { value: 'colorized', label: t('view.processed') },
        { value: 'compare', label: t('view.split') },
        { value: 'overlay', label: t('view.overlay') },
        { value: 'diff', label: t('view.diff') },
    ];

    const getRevisionImageUrl = (revision?: EditorPageRevision | null) => {
        if (!revision) return null;
        return revision.combinedUrl || revision.colorizedUrl || revision.translatedUrl || null;
    };

    const getRevisionNumber = (revisionId: string) => {
        const index = revisions.findIndex(revision => revision.id === revisionId);
        if (index < 0) return null;
        return revisions.length - index;
    };

    const getRevisionLabel = (revisionId: string) => {
        const number = getRevisionNumber(revisionId);
        return number ? t('view.version', { number }) : t('view.versionFallback');
    };

    const compareRevision = compareTarget === 'original'
        ? null
        : revisions.find(revision => revision.id === compareTarget) || null;
    const compareBaseUrl = compareRevision ? getRevisionImageUrl(compareRevision) : selectedPage?.originalUrl || null;
    const compareBaseLabel = compareRevision ? getRevisionLabel(compareRevision.id) : t('view.original');
    const compareOverlayLabel = compareRevision ? t('view.current') : t('view.processed');
    const canCompare = Boolean(hasProcessed && compareBaseUrl);

    const updateImageMetrics = useCallback(() => {
        const img = imageRef.current;
        if (!img || !img.naturalWidth || !img.naturalHeight) return;
        const rect = img.getBoundingClientRect();
        const scale = rect.width / img.naturalWidth;
        setImageMetrics({
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            displayWidth: rect.width,
            displayHeight: rect.height,
            scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
        });
    }, []);

    // Zoom controls - Mouse wheel
    useEffect(() => {
        const handleWheel = (event: WheelEvent) => {
            if (event.ctrlKey || event.metaKey) {
                event.preventDefault();
                const delta = event.deltaY > 0 ? -0.1 : 0.1;
                setZoom(prev => Math.min(Math.max(0.5, prev + delta), 3));
            }
        };
        const el = containerRef.current;
        el?.addEventListener('wheel', handleWheel, { passive: false });
        return () => el?.removeEventListener('wheel', handleWheel);
    }, []);

    useEffect(() => {
        if (!selectedPageId) return;
        setCompareTarget('original');
        setComparePosition(50);
        setOverlayOpacity(65);
        setViewMode(hasProcessed ? 'colorized' : 'original');
    }, [selectedPageId, hasProcessed]);

    useEffect(() => {
        updateImageMetrics();
    }, [selectedPageId, viewMode, zoom, compareTarget, updateImageMetrics]);

    useEffect(() => {
        window.addEventListener('resize', updateImageMetrics);
        return () => window.removeEventListener('resize', updateImageMetrics);
    }, [updateImageMetrics]);

    useEffect(() => {
        if (!selectedPageId || activePanel === 'text') return;
        const layers = Array.isArray(selectedTextLayers)
            ? (selectedTextLayers as EditorTextLayer[])
            : [];
        setTextLayers(layers);
        setActiveTextId(layers[0]?.id || null);
    }, [selectedPageId, selectedTextLayers, activePanel]);

    useEffect(() => {
        if (!hasProcessed && viewMode !== 'original') {
            setViewMode('original');
        }
    }, [hasProcessed, viewMode]);

    useEffect(() => {
        if (activePanel === 'text') {
            setViewMode(hasProcessed ? 'colorized' : 'original');
        }
    }, [activePanel, hasProcessed]);

    useEffect(() => {
        if (compareTarget === 'original') return;
        const revision = revisions.find(item => item.id === compareTarget);
        if (!revision || !getRevisionImageUrl(revision)) {
            setCompareTarget('original');
        }
    }, [compareTarget, revisions]);

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen();
            setIsFullscreen(true);
        } else {
            document.exitFullscreen();
            setIsFullscreen(false);
        }
    };

    const handlePrev = () => {
        if (!selectedPage) return;
        const idx = pages.findIndex(p => p.id === selectedPage.id);
        if (idx > 0) onSelectPage(pages[idx - 1]);
    };

    const handleNext = () => {
        if (!selectedPage) return;
        const idx = pages.findIndex(p => p.id === selectedPage.id);
        if (idx < pages.length - 1) onSelectPage(pages[idx + 1]);
    };

    const handleCompareMove = (event: React.MouseEvent<HTMLDivElement>) => {
        if (!compareRef.current) return;
        const rect = compareRef.current.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const percent = (x / rect.width) * 100;
        setComparePosition(Math.min(100, Math.max(0, percent)));
    };

    const handleCompareTouch = (event: React.TouchEvent<HTMLDivElement>) => {
        if (!compareRef.current) return;
        const touch = event.touches[0];
        if (!touch) return;
        const rect = compareRef.current.getBoundingClientRect();
        const x = touch.clientX - rect.left;
        const percent = (x / rect.width) * 100;
        setComparePosition(Math.min(100, Math.max(0, percent)));
    };

    const handlePanelToggle = (panel: PanelView) => {
        setActivePanel(current => current === panel ? null : panel);
    };

    const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

    const normalizeLayer = (layer: EditorTextLayer): EditorTextLayer => {
        const width = clamp(layer.width, 5, 100);
        const height = clamp(layer.height, 5, 100);
        const x = clamp(layer.x, 0, 100 - width);
        const y = clamp(layer.y, 0, 100 - height);
        const fontSize = Math.max(8, layer.fontSize);
        const lineHeight = Math.max(1, layer.lineHeight);
        return { ...layer, width, height, x, y, fontSize, lineHeight };
    };

    const addTextLayer = () => {
        const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `layer-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const width = 32;
        const height = 14;
        const fontSize = imageMetrics.naturalHeight ? Math.round(imageMetrics.naturalHeight * 0.035) : 32;
        const nextLayer: EditorTextLayer = normalizeLayer({
            id,
            text: t('text.placeholder'),
            x: 50 - width / 2,
            y: 50 - height / 2,
            width,
            height,
            fontSize,
            lineHeight: 1.2,
            fontFamily: 'sans-serif',
            color: '#111111',
            backgroundColor: '#ffffff',
            align: 'center',
        });
        setTextLayers(prev => [nextLayer, ...prev]);
        setActiveTextId(id);
        setActivePanel('text');
    };

    const updateLayer = (id: string, patch: Partial<EditorTextLayer>) => {
        setTextLayers(prev => prev.map(layer => {
            if (layer.id !== id) return layer;
            return normalizeLayer({ ...layer, ...patch });
        }));
    };

    const removeLayer = (id: string) => {
        setTextLayers(prev => prev.filter(layer => layer.id !== id));
        setActiveTextId(prev => (prev === id ? null : prev));
    };

    const handleLayerMouseDown = (event: React.MouseEvent<HTMLDivElement>, layerId: string) => {
        if (activePanel !== 'text') return;
        event.stopPropagation();
        const layer = textLayers.find(item => item.id === layerId);
        const rect = imageRef.current?.getBoundingClientRect();
        if (!layer || !rect) return;
        setActiveTextId(layerId);
        dragRef.current = {
            id: layerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: layer.x,
            originY: layer.y,
            rect,
        };
    };

    useEffect(() => {
        const handleMove = (event: MouseEvent) => {
            const drag = dragRef.current;
            if (!drag) return;
            const dx = event.clientX - drag.startX;
            const dy = event.clientY - drag.startY;

            setTextLayers(prev => prev.map(layer => {
                if (layer.id !== drag.id) return layer;
                const nextX = clamp(drag.originX + (dx / drag.rect.width) * 100, 0, 100 - layer.width);
                const nextY = clamp(drag.originY + (dy / drag.rect.height) * 100, 0, 100 - layer.height);
                return { ...layer, x: nextX, y: nextY };
            }));
        };

        const handleUp = () => {
            dragRef.current = null;
        };

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
        return () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
    }, []);

    const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number) => {
        const lines: string[] = [];
        const paragraphs = text.split('\n');
        paragraphs.forEach((paragraph, idx) => {
            const words = paragraph.split(/\s+/).filter(Boolean);
            let line = '';
            words.forEach(word => {
                const testLine = line ? `${line} ${word}` : word;
                if (ctx.measureText(testLine).width > maxWidth && line) {
                    lines.push(line);
                    line = word;
                } else {
                    line = testLine;
                }
            });
            if (line) lines.push(line);
            if (idx < paragraphs.length - 1) lines.push('');
        });
        return lines.length > 0 ? lines : [''];
    };

    const applyTextLayers = async () => {
        if (!selectedPage || textLayers.length === 0) return;
        const baseUrl = hasProcessed ? processedUrl : selectedPage.originalUrl;

        setIsSavingText(true);
        onToast?.({ message: t('text.saving'), type: 'info' });

        try {
            const response = await fetch(baseUrl);
            if (!response.ok) throw new Error('Failed to load image');
            const blob = await response.blob();
            const bitmap = await createImageBitmap(blob);
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas unavailable');

            ctx.drawImage(bitmap, 0, 0);

            textLayers.forEach(layer => {
                const x = (layer.x / 100) * canvas.width;
                const y = (layer.y / 100) * canvas.height;
                const width = (layer.width / 100) * canvas.width;
                const height = (layer.height / 100) * canvas.height;

                ctx.save();
                ctx.beginPath();
                ctx.rect(x, y, width, height);
                ctx.clip();

                if (layer.backgroundColor) {
                    ctx.fillStyle = layer.backgroundColor;
                    ctx.fillRect(x, y, width, height);
                }

                const fontSize = Math.max(8, layer.fontSize);
                ctx.fillStyle = layer.color;
                ctx.textBaseline = 'top';
                ctx.font = `${fontSize}px ${layer.fontFamily}`;

                const lineHeightPx = fontSize * layer.lineHeight;
                const lines = wrapText(ctx, layer.text, width - 8);
                const totalHeight = lines.length * lineHeightPx;
                const startY = y + Math.max(0, (height - totalHeight) / 2);
                let textX = x + 4;

                if (layer.align === 'center') {
                    ctx.textAlign = 'center';
                    textX = x + width / 2;
                } else if (layer.align === 'right') {
                    ctx.textAlign = 'right';
                    textX = x + width - 4;
                } else {
                    ctx.textAlign = 'left';
                }

                lines.forEach((line, idx) => {
                    ctx.fillText(line, textX, startY + idx * lineHeightPx);
                });
                ctx.restore();
            });

            const outputBlob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob(blobResult => {
                    if (blobResult) resolve(blobResult);
                    else reject(new Error('Failed to export image'));
                }, 'image/png');
            });

            const formData = new FormData();
            formData.append('image', outputBlob, `page-${selectedPage.pageNumber}-text.png`);
            formData.append('layers', JSON.stringify(textLayers));

            const saveResponse = await fetch(`/api/projects/${projectId}/pages/${selectedPage.id}/text`, {
                method: 'POST',
                body: formData,
            });

            if (!saveResponse.ok) {
                const data = await saveResponse.json().catch(() => null);
                throw new Error(data?.error || 'Failed to save text');
            }

            await onRefresh?.();
            onToast?.({ message: t('text.saved'), type: 'success' });
        } catch {
            onToast?.({ message: t('text.failed'), type: 'error' });
        } finally {
            setIsSavingText(false);
        }
    };

    if (!selectedPage) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground bg-muted/20">
                <ImageIcon size={64} className="mb-4 opacity-20" />
                <p>{t('noPage')}</p>
            </div>
        );
    }

    const showSplit = viewMode === 'compare' && canCompare;
    const showOverlay = viewMode === 'overlay' && canCompare;
    const showDiff = viewMode === 'diff' && canCompare;
    const displayUrl = viewMode === 'original' || !hasProcessed ? selectedPage.originalUrl : processedUrl;
    const fontOptions = [
        { value: 'sans-serif', label: t('text.fonts.sans') },
        { value: 'serif', label: t('text.fonts.serif') },
        { value: 'monospace', label: t('text.fonts.mono') },
    ];

    return (
        <div ref={containerRef} className="flex-1 flex flex-col bg-zinc-950 relative overflow-hidden">
            {/* Top Toolbar */}
            <div className="h-12 border-b border-white/5 bg-zinc-900/50 backdrop-blur-md flex items-center justify-between px-4 z-10">
                <div className="flex items-center gap-4 text-xs font-medium text-zinc-400">
                    <span className="bg-zinc-800 px-2 py-0.5 rounded text-white font-mono">
                        #{selectedPage.pageNumber}
                    </span>
                    <span className="truncate max-w-[200px]">{projectName}</span>
                    {selectedPage.status === 'PROCESSING' && (
                        <span className="flex items-center gap-2 text-primary animate-pulse">
                            <Loader2 size={12} className="animate-spin" />
                            {t('processing')}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <div className="hidden lg:flex items-center gap-1 rounded-lg bg-black/30 border border-white/10 p-1">
                        {viewModes.map(mode => {
                            const isDisabled = (mode.value !== 'original' && !hasProcessed) ||
                                (activePanel === 'text' && !['original', 'colorized'].includes(mode.value));
                            return (
                                <button
                                    key={mode.value}
                                    className={cn(
                                        'px-2 py-1 text-[10px] rounded-md uppercase tracking-wide transition-colors',
                                        viewMode === mode.value ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white',
                                        isDisabled && 'opacity-40 cursor-not-allowed hover:text-zinc-400'
                                    )}
                                    onClick={() => setViewMode(mode.value)}
                                    disabled={isDisabled}
                                >
                                    {mode.label}
                                </button>
                            );
                        })}
                    </div>
                    <div className="lg:hidden">
                        <select
                            className="bg-zinc-900 border border-white/10 rounded-md px-2 py-1 text-[10px] text-white"
                            value={viewMode}
                            onChange={(event) => setViewMode(event.target.value as EditorViewMode)}
                        >
                            {viewModes.map(mode => (
                                <option
                                    key={mode.value}
                                    value={mode.value}
                                    disabled={(mode.value !== 'original' && !hasProcessed) ||
                                        (activePanel === 'text' && !['original', 'colorized'].includes(mode.value))}
                                >
                                    {mode.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {(showSplit || showOverlay || showDiff) && (
                        <div className="hidden md:flex items-center gap-2 text-[10px] text-zinc-400 ml-1">
                            <span className="uppercase tracking-wider">{t('view.compareWith')}</span>
                            <select
                                className="bg-zinc-900 border border-white/10 rounded-md px-2 py-1 text-[10px] text-white"
                                value={compareTarget}
                                onChange={(event) => setCompareTarget(event.target.value)}
                            >
                                <option value="original">{t('view.original')}</option>
                                {revisions
                                    .filter(revision => getRevisionImageUrl(revision))
                                    .map(revision => (
                                        <option key={revision.id} value={revision.id}>
                                            {getRevisionLabel(revision.id)}
                                        </option>
                                    ))}
                            </select>
                        </div>
                    )}

                    {showOverlay && (
                        <div className="hidden md:flex items-center gap-2 text-[10px] text-zinc-400">
                            <span className="uppercase tracking-wider">{t('view.opacity')}</span>
                            <input
                                type="range"
                                min={0}
                                max={100}
                                value={overlayOpacity}
                                onChange={(event) => setOverlayOpacity(Number(event.target.value))}
                                className="w-24 accent-primary"
                            />
                            <span className="tabular-nums w-8 text-center">{overlayOpacity}%</span>
                        </div>
                    )}

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePanelToggle('versions')}
                        className={cn('h-8 px-2 gap-2 text-xs', activePanel === 'versions' && 'bg-primary/20 text-primary')}
                    >
                        <History size={14} />
                        {t('versions')}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePanelToggle('text')}
                        className={cn('h-8 px-2 gap-2 text-xs', activePanel === 'text' && 'bg-emerald-500/20 text-emerald-300')}
                    >
                        <Type size={14} />
                        {t('text.button')}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePanelToggle('qa')}
                        className={cn('h-8 px-2 gap-2 text-xs', activePanel === 'qa' && 'bg-amber-500/20 text-amber-400')}
                    >
                        <AlertTriangle size={14} />
                        {t('qa.button')}
                        {qaFlags.length > 0 && (
                            <span className="text-[9px] font-bold px-1 rounded bg-amber-500 text-black">
                                {qaFlags.length}
                            </span>
                        )}
                    </Button>

                    <div className="w-px h-4 bg-white/10 mx-1" />
                    <Button variant="ghost" size="sm" onClick={() => setZoom(prev => Math.max(0.5, prev - 0.1))} className="h-8 w-8 p-0">-</Button>
                    <span className="text-[10px] tabular-nums w-8 text-center">{Math.round(zoom * 100)}%</span>
                    <Button variant="ghost" size="sm" onClick={() => setZoom(prev => Math.min(3, prev + 0.1))} className="h-8 w-8 p-0">+</Button>
                    <div className="w-px h-4 bg-white/10 mx-1" />
                    <Button variant="ghost" size="sm" onClick={toggleFullscreen} className="h-8 w-8 p-0">
                        {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    </Button>
                </div>
            </div>

            {/* Main Area */}
            <div className="flex-1 relative flex overflow-hidden">
                {/* Image Canvas */}
                <div className="flex-1 overflow-auto custom-scrollbar flex items-center justify-center p-8 bg-[url(/grid.svg)] bg-center">
                    <div
                        ref={compareRef}
                        className={cn(
                            'relative transition-transform duration-200 shadow-2xl',
                            showSplit && 'cursor-col-resize'
                        )}
                        style={{ transform: `scale(${zoom})` }}
                        onMouseMove={showSplit ? handleCompareMove : undefined}
                        onTouchMove={showSplit ? handleCompareTouch : undefined}
                    >
                        {showSplit || showOverlay || showDiff ? (
                            <div className="relative">
                                <img
                                    src={compareBaseUrl || selectedPage.originalUrl}
                                    alt={compareBaseLabel}
                                    className="max-h-[85vh] w-auto rounded border border-white/10"
                                />
                                <span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                                    {compareBaseLabel}
                                </span>

                                {showSplit ? (
                                    <>
                                        <div
                                            className="absolute inset-0 overflow-hidden"
                                            style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}
                                        >
                                            <img
                                                src={processedUrl}
                                                alt={compareOverlayLabel}
                                                className="max-h-[85vh] w-auto rounded border border-white/10"
                                            />
                                            <span className="absolute bottom-2 right-2 bg-primary/80 text-white text-[10px] px-1.5 py-0.5 rounded">
                                                {compareOverlayLabel}
                                            </span>
                                        </div>
                                        <div
                                            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.5)]"
                                            style={{ left: `${comparePosition}%` }}
                                        >
                                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 bg-white/20 backdrop-blur-md rounded-full border-2 border-white flex items-center justify-center">
                                                <SlidersHorizontal size={12} className="text-white" />
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="absolute inset-0">
                                        <img
                                            src={processedUrl}
                                            alt={compareOverlayLabel}
                                            className="max-h-[85vh] w-auto rounded border border-white/10"
                                            style={{
                                                opacity: showOverlay ? overlayOpacity / 100 : 1,
                                                mixBlendMode: showDiff ? 'difference' : 'normal',
                                                filter: showDiff ? 'grayscale(1) contrast(1.2)' : 'none',
                                            }}
                                        />
                                        <span className="absolute bottom-2 right-2 bg-primary/80 text-white text-[10px] px-1.5 py-0.5 rounded">
                                            {compareOverlayLabel}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="relative inline-block">
                                <img
                                    ref={imageRef}
                                    onLoad={updateImageMetrics}
                                    src={displayUrl}
                                    alt={`Page ${selectedPage.pageNumber}`}
                                    className={cn(
                                        'max-h-[85vh] w-auto rounded border border-white/10',
                                        selectedPage.status === 'PROCESSING' && 'opacity-50 grayscale blur-sm'
                                    )}
                                />
                                {activePanel === 'text' && (
                                    <div className="absolute inset-0">
                                        {textLayers.map((layer, index) => {
                                            const fontSize = Math.max(8, layer.fontSize * imageMetrics.scale);
                                            const isActive = layer.id === activeTextId;
                                            return (
                                                <div
                                                    key={layer.id}
                                                    role="button"
                                                    tabIndex={0}
                                                    onMouseDown={(event) => handleLayerMouseDown(event, layer.id)}
                                                    onClick={() => setActiveTextId(layer.id)}
                                                    className={cn(
                                                        'absolute rounded border border-dashed bg-white/5 text-[10px] text-white/80 shadow-sm transition',
                                                        isActive ? 'border-emerald-400 shadow-[0_0_0_1px_rgba(16,185,129,0.5)]' : 'border-white/30'
                                                    )}
                                                    style={{
                                                        left: `${layer.x}%`,
                                                        top: `${layer.y}%`,
                                                        width: `${layer.width}%`,
                                                        height: `${layer.height}%`,
                                                        backgroundColor: layer.backgroundColor ? `${layer.backgroundColor}cc` : 'transparent',
                                                    }}
                                                >
                                                    <div
                                                        className="h-full w-full overflow-hidden px-2 py-1"
                                                        style={{
                                                            fontSize,
                                                            lineHeight: layer.lineHeight,
                                                            color: layer.color,
                                                            fontFamily: layer.fontFamily,
                                                            textAlign: layer.align,
                                                            whiteSpace: 'pre-wrap',
                                                        }}
                                                    >
                                                        {layer.text || `${t('text.layerLabel', { number: index + 1 })}`}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {selectedPage.status === 'PROCESSING' && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px]">
                                <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
                                <p className="text-white font-bold tracking-widest text-sm uppercase">{t('reprocessing')}</p>
                            </div>
                        )}

                        {selectedPage.status === 'FAILED' && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-destructive/10 backdrop-blur-[2px]">
                                <AlertCircle className="w-12 h-12 text-destructive mb-4" />
                                <p className="text-white font-bold text-sm">{t('failed')}</p>
                                {processingError && (
                                    <div className="mt-3 max-w-xs text-center text-[11px] text-zinc-200">
                                        <div className="font-semibold text-red-300">{t('error.title', { code: processingError.code })}</div>
                                        <div className="text-zinc-300 mt-1">{processingError.hint || processingError.message}</div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Versions / QA Sidebar */}
                {activePanel === 'versions' && (
                    <div className="w-72 border-l border-white/5 bg-zinc-900/80 backdrop-blur-xl animate-in slide-in-from-right duration-300">
                        <div className="p-4 border-b border-white/5 flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-500">{t('versions')}</h4>
                            <History size={14} className="text-zinc-500" />
                        </div>
                        <div className="p-2 space-y-1 overflow-y-auto max-h-[calc(100vh-16rem)] custom-scrollbar">
                            <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold text-primary uppercase">{t('currentVersion')}</span>
                                    <Clock size={10} className="text-primary" />
                                </div>
                                <div className="text-xs text-zinc-300 line-clamp-2">
                                    {selectedPage.status === 'COMPLETED' ? t('currentSummary') : t('processingSummary')}
                                </div>
                            </div>

                            {revisions.map((revision, index) => {
                                const isCurrent = revision.id === currentRevisionId;
                                const revisionNumber = revisions.length - index;
                                const revisionImageUrl = getRevisionImageUrl(revision);
                                const hasColorized = Boolean(revision.colorizedUrl || revision.combinedUrl || revision.hasColored);
                                const hasTranslated = Boolean(revision.translatedUrl || revision.combinedUrl || revision.hasTranslated);
                                const sourceLabel = (revision.source || revision.type || 'manual').toString().replace('_', ' ');
                                const settings = revision.settings;
                                const settingsSummary = [
                                    settings?.style,
                                    settings?.resolution,
                                    settings?.aiModel,
                                    settings?.targetLang ? String(settings.targetLang).toUpperCase() : undefined,
                                ].filter(Boolean).join(' • ');
                                const canCompareRevision = Boolean(revisionImageUrl && hasProcessed);

                                return (
                                    <div
                                        key={revision.id}
                                        className={cn(
                                            'p-3 rounded-lg border border-white/5 hover:border-white/10 bg-zinc-800/50 group transition-all space-y-2',
                                            isCurrent && 'border-primary/30'
                                        )}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-mono text-zinc-500">V{revisionNumber}</span>
                                            <span className="text-[10px] text-zinc-500">
                                                {revision.createdAt ? new Date(revision.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-zinc-400 uppercase tracking-wide">
                                            {hasColorized && <Palette size={12} className="text-primary" />}
                                            {hasTranslated && <Languages size={12} className="text-secondary" />}
                                            <span>{sourceLabel}</span>
                                            {isCurrent && (
                                                <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary">{t('view.current')}</span>
                                            )}
                                        </div>
                                        {settingsSummary && (
                                            <div className="text-[10px] text-zinc-500">{settingsSummary}</div>
                                        )}
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className={cn(
                                                    'h-7 px-2 text-[10px] gap-1.5',
                                                    !canCompareRevision && 'opacity-40 cursor-not-allowed'
                                                )}
                                                onClick={() => {
                                                    if (!canCompareRevision) return;
                                                    setCompareTarget(revision.id);
                                                    setViewMode('compare');
                                                }}
                                                disabled={!canCompareRevision}
                                            >
                                                <SlidersHorizontal size={10} />
                                                {t('compare')}
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className={cn(
                                                    'h-7 px-2 text-[10px] gap-1.5',
                                                    (isCurrent || !revisionImageUrl || isProcessing) && 'opacity-40 cursor-not-allowed'
                                                )}
                                                onClick={() => {
                                                    if (!revisionImageUrl || isCurrent) return;
                                                    onRestoreRevision(selectedPage.id, revision.id);
                                                }}
                                                disabled={isCurrent || !revisionImageUrl || isProcessing}
                                            >
                                                <RotateCcw size={10} />
                                                {t('restore')}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}

                            {revisions.length === 0 && (
                                <div className="p-8 text-center">
                                    <History size={24} className="mx-auto mb-2 text-zinc-700" />
                                    <p className="text-[10px] text-zinc-600">{t('noVersions')}</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activePanel === 'qa' && (
                    <div className="w-72 border-l border-white/5 bg-zinc-900/80 backdrop-blur-xl animate-in slide-in-from-right duration-300">
                        <div className="p-4 border-b border-white/5 flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-500">{t('qa.title')}</h4>
                            <AlertTriangle size={14} className="text-amber-500" />
                        </div>
                        <div className="p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-16rem)] custom-scrollbar">
                            {processingError && (
                                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 space-y-1">
                                    <div className="font-semibold">{t('error.title', { code: processingError.code })}</div>
                                    <div className="text-[11px] text-red-200/90">{processingError.message}</div>
                                    {processingError.hint && (
                                        <div className="text-[11px] text-red-100/80">{processingError.hint}</div>
                                    )}
                                </div>
                            )}

                            {qaFlags.length === 0 ? (
                                <div className="text-xs text-zinc-500">{t('qa.none')}</div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="text-[10px] text-amber-400 uppercase tracking-wide">
                                        {t('qa.flags', { count: qaFlags.length })}
                                    </div>
                                    {qaFlags.map(flag => (
                                        <div
                                            key={flag.id}
                                            className={cn(
                                                'rounded-lg border px-3 py-2 text-xs',
                                                flag.level === 'error' && 'border-red-500/30 bg-red-500/10 text-red-400',
                                                flag.level === 'warning' && 'border-amber-500/30 bg-amber-500/10 text-amber-400',
                                                flag.level === 'info' && 'border-blue-500/30 bg-blue-500/10 text-blue-400'
                                            )}
                                        >
                                            <div className="font-semibold">{flag.label}</div>
                                            {flag.detail && (
                                                <div className="text-[10px] text-zinc-400 mt-1">{flag.detail}</div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="space-y-2 text-xs text-zinc-400">
                                <div className="flex items-center justify-between">
                                    <span>{t('qa.detection')}</span>
                                    <span className="text-white">{detectionConfidenceLabel}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span>{t('qa.color')}</span>
                                    <span className="text-white text-right">{colorConfidenceLabel}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span>{t('qa.text')}</span>
                                    <span className="text-white text-right">{translationConfidenceLabel}</span>
                                </div>
                                {translationLanguage && (
                                    <div className="flex items-center justify-between">
                                        <span>{t('qa.language')}</span>
                                        <span className="text-white">{translationLanguage}</span>
                                    </div>
                                )}
                                {lastCheckedAt && (
                                    <div className="text-[10px] text-zinc-500">
                                        {t('qa.lastCheck', { time: new Date(lastCheckedAt).toLocaleString() })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {activePanel === 'text' && (
                    <div className="w-80 border-l border-white/5 bg-zinc-900/80 backdrop-blur-xl animate-in slide-in-from-right duration-300">
                        <div className="p-4 border-b border-white/5 flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-500">{t('text.title')}</h4>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={addTextLayer}
                                className="h-7 px-2 text-[10px] gap-1.5"
                            >
                                <Plus size={12} />
                                {t('text.add')}
                            </Button>
                        </div>
                        <div className="p-3 space-y-3 overflow-y-auto max-h-[calc(100vh-18rem)] custom-scrollbar">
                            {textLayers.length === 0 ? (
                                <div className="rounded-lg border border-white/10 bg-zinc-800/50 px-4 py-6 text-center text-xs text-zinc-400">
                                    {t('text.empty')}
                                </div>
                            ) : (
                                textLayers.map((layer, index) => {
                                    const isActive = layer.id === activeTextId;
                                    return (
                                        <div
                                            key={layer.id}
                                            className={cn(
                                                'rounded-xl border p-3 space-y-3 transition',
                                                isActive ? 'border-emerald-400/60 bg-emerald-500/10' : 'border-white/10 bg-zinc-800/50'
                                            )}
                                            onClick={() => setActiveTextId(layer.id)}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                                    {t('text.layerLabel', { number: index + 1 })}
                                                </span>
                                                <button
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        removeLayer(layer.id);
                                                    }}
                                                    className="text-zinc-500 hover:text-red-400 transition"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>

                                            <div className="space-y-1">
                                                <label className="text-[10px] uppercase tracking-widest text-zinc-500">{t('text.fields.text')}</label>
                                                <textarea
                                                    value={layer.text}
                                                    onChange={(event) => updateLayer(layer.id, { text: event.target.value })}
                                                    className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white/90 focus:outline-none focus:border-emerald-400/60"
                                                    rows={3}
                                                />
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 text-[10px]">
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.font')}</span>
                                                    <select
                                                        value={layer.fontFamily}
                                                        onChange={(event) => updateLayer(layer.id, { fontFamily: event.target.value })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    >
                                                        {fontOptions.map(option => (
                                                            <option key={option.value} value={option.value}>{option.label}</option>
                                                        ))}
                                                    </select>
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.align')}</span>
                                                    <select
                                                        value={layer.align}
                                                        onChange={(event) => updateLayer(layer.id, { align: event.target.value as EditorTextLayer['align'] })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    >
                                                        <option value="left">{t('text.align.left')}</option>
                                                        <option value="center">{t('text.align.center')}</option>
                                                        <option value="right">{t('text.align.right')}</option>
                                                    </select>
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.size')}</span>
                                                    <input
                                                        type="number"
                                                        min={8}
                                                        value={layer.fontSize}
                                                        onChange={(event) => updateLayer(layer.id, { fontSize: Number(event.target.value) })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.lineHeight')}</span>
                                                    <input
                                                        type="number"
                                                        step={0.1}
                                                        min={1}
                                                        value={layer.lineHeight}
                                                        onChange={(event) => updateLayer(layer.id, { lineHeight: Number(event.target.value) })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    />
                                                </label>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 text-[10px]">
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.color')}</span>
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="color"
                                                            value={layer.color}
                                                            onChange={(event) => updateLayer(layer.id, { color: event.target.value })}
                                                            className="h-7 w-7 rounded border border-white/10 bg-transparent"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={layer.color.toUpperCase()}
                                                            onChange={(event) => updateLayer(layer.id, { color: event.target.value })}
                                                            className="flex-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90 font-mono"
                                                        />
                                                    </div>
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.background')}</span>
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="color"
                                                            value={layer.backgroundColor}
                                                            onChange={(event) => updateLayer(layer.id, { backgroundColor: event.target.value })}
                                                            className="h-7 w-7 rounded border border-white/10 bg-transparent"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={layer.backgroundColor.toUpperCase()}
                                                            onChange={(event) => updateLayer(layer.id, { backgroundColor: event.target.value })}
                                                            className="flex-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90 font-mono"
                                                        />
                                                    </div>
                                                </label>
                                            </div>

                                            <div className="grid grid-cols-4 gap-2 text-[10px]">
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.x')}</span>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={100}
                                                        value={Math.round(layer.x)}
                                                        onChange={(event) => updateLayer(layer.id, { x: Number(event.target.value) })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.y')}</span>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={100}
                                                        value={Math.round(layer.y)}
                                                        onChange={(event) => updateLayer(layer.id, { y: Number(event.target.value) })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.width')}</span>
                                                    <input
                                                        type="number"
                                                        min={5}
                                                        max={100}
                                                        value={Math.round(layer.width)}
                                                        onChange={(event) => updateLayer(layer.id, { width: Number(event.target.value) })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="uppercase tracking-widest text-zinc-500">{t('text.fields.height')}</span>
                                                    <input
                                                        type="number"
                                                        min={5}
                                                        max={100}
                                                        value={Math.round(layer.height)}
                                                        onChange={(event) => updateLayer(layer.id, { height: Number(event.target.value) })}
                                                        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white/90"
                                                    />
                                                </label>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                        <div className="p-3 border-t border-white/5 flex items-center justify-between">
                            <span className="text-[10px] text-zinc-500 uppercase tracking-widest">{t('text.applyHint')}</span>
                            <Button
                                variant="cosmic"
                                size="sm"
                                onClick={applyTextLayers}
                                disabled={isSavingText || textLayers.length === 0 || isProcessing || selectedPage.status === 'PROCESSING'}
                            >
                                {isSavingText ? t('text.saving') : t('text.apply')}
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom Nav Overlays */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 z-10">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={handlePrev}
                    disabled={pages.indexOf(selectedPage) === 0}
                    className="h-8 w-8 p-0 rounded-full"
                >
                    <ChevronLeft size={16} />
                </Button>
                <div className="px-2 font-mono text-xs font-bold min-w-[60px] text-center tabular-nums">
                    {selectedPage.pageNumber} / {pages.length}
                </div>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleNext}
                    disabled={pages.indexOf(selectedPage) === pages.length - 1}
                    className="h-8 w-8 p-0 rounded-full"
                >
                    <ChevronRight size={16} />
                </Button>
            </div>
        </div>
    );
}
