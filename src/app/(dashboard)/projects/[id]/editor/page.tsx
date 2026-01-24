'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { useSession } from 'next-auth/react';
import { createLogger } from '@/lib/utils/logger';
import { EditorHeader } from '@/components/projects/editor/EditorHeader';
import { EditorSidebar } from '@/components/projects/editor/EditorSidebar';
import { EditorCanvas } from '@/components/projects/editor/EditorCanvas';
import { CharacterColorsModal, MagicFixModal, PageSettingsModal, StyleModal, TranslateModal, UpgradeModal } from '@/components/projects/editor/EditorModals';
import { EditorToast } from '@/components/projects/editor/EditorToast';
import type { EditorPage, EditorProject } from '@/components/projects/editor/types';
import { useTranslations } from 'next-intl';

const logger = createLogger('project-editor');

export default function EditorPage() {
    const t = useTranslations('projects.editor');
    const tDetail = useTranslations('projects.detail');
    const params = useParams();
    const router = useRouter();
    const [project, setProject] = useState<EditorProject | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const [selectedPage, setSelectedPage] = useState<EditorPage | null>(null);
    const [error, setError] = useState('');
    const [showOptions, setShowOptions] = useState(false);

    // Pro State & UI Feedback
    const { data: session } = useSession();
    const userPlan = session?.user?.plan || 'FREE';
    const isPro = userPlan === 'PRO' || userPlan === 'PRO_PLUS';
    const isProPlus = userPlan === 'PRO_PLUS';
    const [showUpgradeModal, setShowUpgradeModal] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [_downloadProgress, setDownloadProgress] = useState<string>('');
    const [showDownloadMenu, setShowDownloadMenu] = useState(false);
    const [loadedThumbnails, setLoadedThumbnails] = useState<Set<string>>(new Set());

    // Auto-hide toast
    useEffect(() => {
        if (toast) {
            const timer = setTimeout(() => setToast(null), 3000);
            return () => clearTimeout(timer);
        }
    }, [toast]);

    // Modal Interaction State
    const [activeModal, setActiveModal] = useState<'magic' | 'style' | 'settings' | 'colors' | 'translate' | 'delete' | 'upload' | null>(null);
    const [magicPrompt, setMagicPrompt] = useState('');
    const [tempStyle, setTempStyle] = useState<string>('ANIME');
    const [targetLang, setTargetLang] = useState<string>('en'); // Default target lang local state
    const [pageSettings, setPageSettings] = useState<{ style: string; resolution: string; aiModel: 'FLASH' | 'PRO' }>({
        style: 'ANIME',
        resolution: 'HD',
        aiModel: 'FLASH',
    });

    const selectedPageIdRef = useRef<string | null>(null);

    // Update ref when selectedPage changes
    useEffect(() => {
        selectedPageIdRef.current = selectedPage?.id || null;
    }, [selectedPage]);

    const fetchProject = useCallback(async () => {
        try {
            const res = await fetch(`/api/projects/${params.id}`);
            if (!res.ok) {
                if (res.status === 404) {
                    router.push('/projects');
                    return;
                }
                throw new Error(t('canvas.failed'));
            }
            const data = await res.json();
            setProject(data.project);

            // Handle initial load or update
            if (data.project.pages.length > 0) {
                if (!selectedPageIdRef.current) {
                    setSelectedPage(data.project.pages[0]);
                } else {
                    const updated = data.project.pages.find((p: EditorPage) => p.id === selectedPageIdRef.current);
                    if (updated) setSelectedPage(updated);
                }
            }
        } catch {
            setError(t('canvas.failed'));
        } finally {
            setIsLoading(false);
        }
    }, [params.id, router, t]);

    useEffect(() => {
        if (params.id) fetchProject();
    }, [params.id, fetchProject]);

    const processingJob = project?.processingJobs?.[0] ?? null;
    const isJobActive = processingJob?.status === 'RUNNING' || processingJob?.status === 'QUEUED';
    const isJobPaused = processingJob?.status === 'PAUSED';
    const hasProcessingPages = project?.pages?.some(page => page.status === 'PROCESSING') ?? false;
    const hasFailedPages = project?.pages?.some(page => page.status === 'FAILED') ?? false;
    const hasPendingPages = project?.pages?.some(page => page.status === 'PENDING') ?? false;

    useEffect(() => {
        if (project?.status === 'PROCESSING' || hasProcessingPages || isJobActive) {
            const interval = setInterval(fetchProject, 2000);
            return () => clearInterval(interval);
        }
    }, [project?.status, hasProcessingPages, isJobActive, fetchProject]);

    const startProcessing = async () => {
        if (!project) return;
        setIsProcessing(true);
        setError('');
        try {
            const res = await fetch(`/api/projects/${project.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'start' }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || t('toast.failed'));
            }
            await fetchProject();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('toast.failed'));
        } finally {
            setIsProcessing(false);
        }
    };

    const pauseProcessing = async () => {
        if (!project) return;
        setIsProcessing(true);
        setError('');
        try {
            const res = await fetch(`/api/projects/${project.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'pause' }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || t('toast.failed'));
            }
            setToast({ message: t('toast.paused'), type: 'info' });
            await fetchProject();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('toast.failed'));
        } finally {
            setIsProcessing(false);
        }
    };

    const resumeProcessing = async () => {
        if (!project) return;
        setIsProcessing(true);
        setError('');
        try {
            const res = await fetch(`/api/projects/${project.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'resume' }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || t('toast.failed'));
            }
            setToast({ message: t('toast.resumed'), type: 'success' });
            await fetchProject();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('toast.failed'));
        } finally {
            setIsProcessing(false);
        }
    };

    const retryFailed = async () => {
        if (!project) return;
        setIsProcessing(true);
        setError('');
        try {
            const res = await fetch(`/api/projects/${project.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'retry_failed' }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || t('toast.failed'));
            }
            setToast({ message: t('toast.retrying'), type: 'info' });
            await fetchProject();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('toast.failed'));
        } finally {
            setIsProcessing(false);
        }
    };

    const requirePlan = (tier: 'PRO' | 'PRO_PLUS') => {
        const hasAccess = tier === 'PRO_PLUS' ? isProPlus : isPro;
        if (!hasAccess) {
            setShowUpgradeModal(true);
            return false;
        }
        return true;
    };

    const handleToggleOptions = () => {
        if (!requirePlan('PRO')) return;
        setShowOptions((prev) => !prev);
    };

    useEffect(() => {
        if (!isPro && showOptions) setShowOptions(false);
    }, [isPro, showOptions]);

    const handleDownload = async (output: 'zip' | 'pdf', scope: 'all' | 'completed' = 'all') => {
        if (!project) return;
        setShowDownloadMenu(false);
        setIsDownloading(true);
        setDownloadProgress(t('download'));
        setToast({ message: tDetail('toast.preparing', { format: output.toUpperCase() }), type: 'info' });

        try {
            const response = await fetch(`/api/projects/${project.id}/download?output=${output}&scope=${scope}`);

            if (!response.ok) {
                const message = await response.text().catch(() => '');
                throw new Error(message || 'Download failed');
            }

            setDownloadProgress('Downloading...');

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

            setToast({ message: tDetail('toast.downloadComplete'), type: 'success' });
        } catch (err) {
            logger.error('Download error', err);
            setToast({ message: err instanceof Error ? err.message : tDetail('toast.downloadFailed'), type: 'error' });
        } finally {
            setIsDownloading(false);
            setDownloadProgress('');
        }
    };

    const handleDeletePage = async () => {
        if (!selectedPage || !project) return;
        if (!requirePlan('PRO')) return;

        if (!confirm(t('modals.delete.confirm'))) return;

        setIsProcessing(true);
        setToast({ message: t('toast.deleting'), type: 'info' });

        try {
            const res = await fetch(`/api/projects/${project.id}/pages/${selectedPage.id}`, {
                method: 'DELETE',
            });
            if (!res.ok) throw new Error('Failed to delete page');

            await fetchProject();
            setActiveModal(null);
            setToast({ message: t('toast.deleted'), type: 'success' });

            const _deletedIdx = project.pages.findIndex(p => p.id === selectedPage.id);
            if (project.pages.length > 1) {
                setSelectedPage(null);
                selectedPageIdRef.current = null;
            }
        } catch {
            setError(t('toast.deleteFailed'));
            setToast({ message: t('toast.deleteFailed'), type: 'error' });
        } finally {
            setIsProcessing(false);
        }
    };

    const handleRestoreRevision = useCallback(async (pageId: string, revisionId: string) => {
        if (!project) return;
        setIsProcessing(true);
        setToast({ message: t('toast.restoring'), type: 'info' });

        try {
            const res = await fetch(`/api/projects/${project.id}/pages/${pageId}/revert`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ revisionId }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => null);
                throw new Error(data?.error || t('toast.restoreFailed'));
            }

            await fetchProject();
            setToast({ message: t('toast.restored'), type: 'success' });
        } catch (err) {
            setToast({ message: err instanceof Error ? err.message : t('toast.restoreFailed'), type: 'error' });
        } finally {
            setIsProcessing(false);
        }
    }, [project, fetchProject, t]);

    const handleRegeneratePage = async (
        withMagic = false,
        withStyle = false,
        actionsOverride?: { colorize?: boolean; translate?: boolean },
        overrideLang?: string,
        overrides?: { style?: string; resolution?: string; aiModel?: 'FLASH' | 'PRO' }
    ) => {
        if (!selectedPage || !project) return;
        if (!requirePlan('PRO')) return;

        setIsProcessing(true);
        setActiveModal(null);
        setToast({ message: t('toast.starting'), type: 'info' });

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
                resolution?: string;
                aiModel?: 'FLASH' | 'PRO';
            } = {};
            if (withMagic && magicPrompt) body.prompt = magicPrompt;
            if (withStyle && tempStyle) body.style = tempStyle;
            if (overrideLang) body.targetLang = overrideLang;
            if (actionsOverride) body.actions = actionsOverride;
            if (overrides?.style) body.style = overrides.style;
            if (overrides?.resolution) body.resolution = overrides.resolution;
            if (overrides?.aiModel) body.aiModel = overrides.aiModel;

            const res = await fetch(`/api/projects/${project.id}/pages/${selectedPage.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            if (!res.ok) throw new Error(t('toast.failed'));

            setToast({ message: t('toast.started'), type: 'success' });
            await fetchProject();
        } catch {
            setError(t('toast.failed'));
            setToast({ message: t('toast.failed'), type: 'error' });
            await fetchProject();
        } finally {
            setIsProcessing(false);
        }
    };

    const handleContextualAction = (action: 'colorize' | 'translate') => {
        if (!project || !selectedPage) return;

        if (action === 'translate') {
            if (requirePlan('PRO')) setActiveModal('translate');
        } else {
            handleRegeneratePage(false, false, {
                colorize: true,
                translate: false
            });
        }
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
                <p className="text-muted-foreground font-medium">{t('loading')}</p>
            </div>
        );
    }

    if (!project) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4">
                <div className="text-center space-y-4">
                    <h2 className="text-2xl font-bold">{t('canvas.noPage')}</h2>
                    <Link href="/projects"><Button>{t('back')}</Button></Link>
                </div>
            </div>
        );
    }

    const _progress = project.totalPages > 0 ? (project.processedPages / project.totalPages) * 100 : 0;
    const canProcess = hasPendingPages && !isJobActive && !isJobPaused;
    const canDownload = project.pages.some(p => p.status === 'COMPLETED');
    const openPageSettings = () => {
        if (!project) return;
        if (!requirePlan('PRO')) return;
        setPageSettings({
            style: project.colorStyle,
            resolution: project.resolution,
            aiModel: (project.aiModel as 'FLASH' | 'PRO') || 'FLASH',
        });
        setActiveModal('settings');
    };
    const openCharacterColors = () => {
        if (!requirePlan('PRO')) return;
        setActiveModal('colors');
    };

    const handleRecolorizeAll = async () => {
        if (!project) return;
        if (!requirePlan('PRO')) return;

        const pagesToUpdate = project.pages.filter(page => page.colorizedUrl || page.combinedUrl);
        if (pagesToUpdate.length === 0) {
            setToast({ message: t('toast.recolorNone'), type: 'info' });
            return;
        }

        setIsProcessing(true);
        setToast({ message: t('toast.recolorizing'), type: 'info' });

        try {
            for (const page of pagesToUpdate) {
                await fetch(`/api/projects/${project.id}/pages/${page.id}/process`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ actions: { colorize: true, translate: Boolean(project.doTranslate) } }),
                });
            }
            await fetchProject();
            setToast({ message: t('toast.recolorStarted'), type: 'success' });
        } catch {
            setToast({ message: t('toast.recolorFailed'), type: 'error' });
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="h-[calc(100vh-8rem)] w-full flex flex-col bg-transparent overflow-hidden relative space-y-6">
            {/* Header */}
            <EditorHeader
                project={project}
                processingJob={processingJob}
                showOptions={showOptions}
                isPro={isPro}
                isProPlus={isProPlus}
                onToggleOptions={handleToggleOptions}
                onCloseOptions={() => setShowOptions(false)}
                onOpenMagic={() => { if (requirePlan('PRO_PLUS')) setActiveModal('magic'); }}
                onOpenStyle={() => { if (requirePlan('PRO')) setActiveModal('style'); }}
                onOpenSettings={openPageSettings}
                onOpenColors={openCharacterColors}
                onRegenerate={() => handleRegeneratePage(false, false)}
                onTranslate={() => handleContextualAction('translate')}
                onColorize={() => handleContextualAction('colorize')}
                onDelete={handleDeletePage}
                isDownloading={isDownloading}
                canDownload={canDownload}
                showDownloadMenu={showDownloadMenu}
                onToggleDownloadMenu={() => setShowDownloadMenu(!showDownloadMenu)}
                onCloseDownloadMenu={() => setShowDownloadMenu(false)}
                onDownload={handleDownload}
                canProcess={canProcess}
                isProcessing={isProcessing}
                onStartProcessing={startProcessing}
                onPauseProcessing={pauseProcessing}
                onResumeProcessing={resumeProcessing}
                onRetryFailed={retryFailed}
                hasFailedPages={hasFailedPages}
            />

            {/* Error Banner */}
            {error && <div className="bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 px-4 py-2 text-sm text-center font-medium max-w-7xl mx-auto">{error}</div>}

            <div className="flex-1 w-full max-w-7xl mx-auto flex overflow-hidden rounded-2xl border border-border shadow-2xl bg-card/50 backdrop-blur-sm">
                {/* Sidebar */}
                <EditorSidebar
                    pages={project.pages}
                    selectedPageId={selectedPage?.id ?? null}
                    loadedThumbnails={loadedThumbnails}
                    onSelectPage={setSelectedPage}
                    onThumbnailLoad={(pageId) => setLoadedThumbnails(prev => new Set([...prev, pageId]))}
                />

                {/* Canvas */}
                <EditorCanvas
                    projectId={project.id}
                    projectName={project.name}
                    pages={project.pages}
                    selectedPage={selectedPage}
                    onSelectPage={setSelectedPage}
                    isProcessing={isProcessing}
                    onRestoreRevision={handleRestoreRevision}
                    onRefresh={fetchProject}
                    onToast={setToast}
                />
            </div>

            {/* Modals */}
            <MagicFixModal
                open={activeModal === 'magic'}
                prompt={magicPrompt}
                onPromptChange={setMagicPrompt}
                onClose={() => setActiveModal(null)}
                onApply={() => handleRegeneratePage(true, false)}
            />
            <StyleModal
                open={activeModal === 'style'}
                tempStyle={tempStyle}
                onSelectStyle={setTempStyle}
                onClose={() => setActiveModal(null)}
                onApply={() => handleRegeneratePage(false, true)}
            />
            <PageSettingsModal
                open={activeModal === 'settings'}
                settings={pageSettings}
                userPlan={userPlan}
                isProPlus={isProPlus}
                onChange={setPageSettings}
                onClose={() => setActiveModal(null)}
                onApply={() => handleRegeneratePage(false, false, undefined, undefined, pageSettings)}
            />
            <CharacterColorsModal
                open={activeModal === 'colors'}
                projectId={project.id}
                isProcessing={isProcessing}
                onClose={() => setActiveModal(null)}
                onApplyAll={handleRecolorizeAll}
            />
            <TranslateModal
                open={activeModal === 'translate'}
                targetLang={targetLang}
                onTargetLangChange={setTargetLang}
                onClose={() => setActiveModal(null)}
                onTranslate={() => handleRegeneratePage(false, false, { translate: true, colorize: false }, targetLang)}
            />
            <UpgradeModal
                open={showUpgradeModal}
                onClose={() => setShowUpgradeModal(false)}
                onUpgrade={() => window.open('/pricing', '_blank')}
            />

            <EditorToast toast={toast} />
        </div >
    );
}
