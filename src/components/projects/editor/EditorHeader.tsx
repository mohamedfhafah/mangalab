"use client";

import Link from 'next/link';
import { Button } from '@/components/ui';
import { ArrowLeft, Download, Lock, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EditorOptionsMenu } from './EditorOptionsMenu';
import type { EditorProcessingJob, EditorProject } from './types';
import { useTranslations } from 'next-intl';

interface EditorHeaderProps {
    project: EditorProject;
    processingJob?: EditorProcessingJob | null;
    showOptions: boolean;
    isPro: boolean;
    isProPlus: boolean;
    onToggleOptions: () => void;
    onCloseOptions: () => void;
    onOpenMagic: () => void;
    onOpenStyle: () => void;
    onOpenSettings: () => void;
    onOpenColors: () => void;
    onRegenerate: () => void;
    onTranslate: () => void;
    onColorize: () => void;
    onDelete: () => void;
    isDownloading: boolean;
    canDownload: boolean;
    showDownloadMenu: boolean;
    onToggleDownloadMenu: () => void;
    onCloseDownloadMenu: () => void;
    onDownload: (output: 'zip' | 'pdf', scope?: 'all' | 'completed') => void;
    canProcess: boolean;
    isProcessing: boolean;
    onStartProcessing: () => void;
    onPauseProcessing: () => void;
    onResumeProcessing: () => void;
    onRetryFailed: () => void;
    hasFailedPages: boolean;
}

export function EditorHeader({
    project,
    processingJob,
    showOptions,
    isPro,
    isProPlus,
    onToggleOptions,
    onCloseOptions,
    onOpenMagic,
    onOpenStyle,
    onOpenSettings,
    onOpenColors,
    onRegenerate,
    onTranslate,
    onColorize,
    onDelete,
    isDownloading,
    canDownload,
    showDownloadMenu,
    onToggleDownloadMenu,
    onCloseDownloadMenu,
    onDownload,
    canProcess,
    isProcessing,
    onStartProcessing,
    onPauseProcessing,
    onResumeProcessing,
    onRetryFailed,
    hasFailedPages,
}: EditorHeaderProps) {
    const t = useTranslations('projects.editor');
    const tDetail = useTranslations('projects.detail');
    const isJobActive = processingJob?.status === 'RUNNING' || processingJob?.status === 'QUEUED';
    const isJobPaused = processingJob?.status === 'PAUSED';
    const showAllDownloads = project.status === 'COMPLETED';
    const showRetryFailed = hasFailedPages && !isJobActive && !isJobPaused;
    const primaryLabel = isJobActive
        ? `${tDetail('status.PROCESSING')}...`
        : isJobPaused
            ? t('resumeProcessing')
            : project.status === 'COMPLETED'
                ? `✓ ${t('completed')}`
                : t('startProcessing');
    const primaryDisabled = isProcessing
        || isJobActive
        || (!canProcess && !isJobPaused)
        || (project.status === 'COMPLETED' && !isJobPaused);

    return (
        <header className="flex-none h-16 flex items-center justify-between z-20 w-full max-w-7xl mx-auto px-2">
            <div className="flex items-center gap-4 flex-1 min-w-0 mr-4">
                <Link href={`/projects/${project.id}`}>
                    <Button variant="ghost" className="rounded-full hover:bg-muted border border-border hover:border-border/80 transition-all gap-2 px-4 group text-sm flex-shrink-0">
                        <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                        {t('back')}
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
                            {tDetail(`status.${project.status}`)}
                        </span>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-2 relative flex-shrink-0">
                <Button
                    variant="ghost"
                    onClick={onToggleOptions}
                    className={cn("gap-2", showOptions && "bg-muted text-foreground", !isPro && "opacity-80")}
                    aria-disabled={!isPro}
                >
                    <Settings size={18} /> <span className="hidden sm:inline">{t('options.title')}</span>
                    {!isPro && (
                        <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                            <Lock size={10} />
                            Pro
                        </span>
                    )}
                </Button>

                {showOptions && (
                    <EditorOptionsMenu
                        project={project}
                        isProPlus={isProPlus}
                        onClose={onCloseOptions}
                        onOpenMagic={onOpenMagic}
                        onOpenStyle={onOpenStyle}
                        onOpenSettings={onOpenSettings}
                        onOpenColors={onOpenColors}
                        onRegenerate={onRegenerate}
                        onTranslate={onTranslate}
                        onColorize={onColorize}
                        onDelete={onDelete}
                    />
                )}

                {canDownload && (
                    <div className="relative">
                        <Button
                            variant="secondary"
                            onClick={() => !isDownloading && onToggleDownloadMenu()}
                            isLoading={isDownloading}
                            icon={Download}
                            className="bg-muted text-muted-foreground border-border hover:bg-muted/80 hover:text-foreground backdrop-blur-sm"
                        >
                            {isDownloading ? '' : t('download')}
                        </Button>
                        {showDownloadMenu && !isDownloading && (
                            <>
                                <div className="fixed inset-0 z-30" onClick={onCloseDownloadMenu} />
                                <div className="absolute right-0 top-full mt-2 w-52 bg-card border border-border rounded-xl shadow-xl z-40 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                    {showAllDownloads && (
                                        <>
                                            <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border/50 text-foreground" onClick={() => onDownload('zip', 'all')}>
                                                {tDetail('archiveZip')}
                                            </button>
                                            <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border/50 text-foreground" onClick={() => onDownload('pdf', 'all')}>
                                                {tDetail('documentPdf')}
                                            </button>
                                        </>
                                    )}
                                    <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors border-b border-border/50 text-foreground" onClick={() => onDownload('zip', 'completed')}>
                                        {tDetail('archiveZipCompleted')}
                                    </button>
                                    <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 text-left text-sm transition-colors text-foreground" onClick={() => onDownload('pdf', 'completed')}>
                                        {tDetail('documentPdfCompleted')}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                )}

                {showRetryFailed && (
                    <Button
                        variant="secondary"
                        onClick={onRetryFailed}
                        disabled={isProcessing}
                        className="bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-amber-500/20"
                    >
                        {t('retryFailed')}
                    </Button>
                )}

                {isJobActive && (
                    <Button
                        variant="outline"
                        onClick={onPauseProcessing}
                        disabled={isProcessing}
                        className="border-border"
                    >
                        {t('pause')}
                    </Button>
                )}

                <Button
                    variant={project.status === 'COMPLETED' ? "outline" : "cosmic"}
                    onClick={isJobPaused ? onResumeProcessing : onStartProcessing}
                    disabled={primaryDisabled}
                    isLoading={isProcessing || isJobActive}
                    className={cn(
                        project.status === 'COMPLETED'
                            ? "bg-green-500/10 border-green-500/20 text-green-500 cursor-default hover:bg-green-500/10 hover:text-green-500"
                            : ""
                    )}
                >
                    {primaryLabel}
                </Button>
            </div>
        </header>
    );
}
