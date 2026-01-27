'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Button, Card, MangaBackground } from '@/components/ui';
import { UploadedFile } from '@/components/common/FileUpload';
import { CharacterWizardStep, CharacterProfileData } from '@/components/character-profile';
import { SUPPORTED_LANGUAGES } from '@/config';
import { ProjectWizardProgress } from '@/components/projects/new/ProjectWizardProgress';
import { ProjectQuickGuide } from '@/components/projects/new/ProjectQuickGuide';
import { ProjectUploadStep } from '@/components/projects/new/ProjectUploadStep';
import { ProjectSettingsStep } from '@/components/projects/new/ProjectSettingsStep';
import { ProjectReviewStep } from '@/components/projects/new/ProjectReviewStep';
import type { ExtractedPage, ProjectSettings, SeriesOption } from '@/components/projects/new/types';
import { extractPagesFromPDF } from '@/lib/storage/pdf';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations } from 'next-intl';
import { readPreferences, getProjectDefaults } from '@/lib/preferences';
import { getCreditsPerPage as getCreditsPerPageForResolution } from '@/lib/billing/pricing';

const logger = createLogger('project-wizard');

export default function NewProjectPage() {
    const t = useTranslations('projects.new');
    const { data: session, status } = useSession();
    const router = useRouter();
    const [step, setStep] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [error, setError] = useState('');

    const [_uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
    const [extractedPages, setExtractedPages] = useState<ExtractedPage[]>([]);
    const [projectName, setProjectName] = useState('');
    const [characters, setCharacters] = useState<CharacterProfileData[]>([]);
    const [tempProjectId, _setTempProjectId] = useState<string | null>(null);
    const [seriesOptions, setSeriesOptions] = useState<SeriesOption[]>([]);
    const [isSeriesLoading, setIsSeriesLoading] = useState(false);

    const [settings, setSettings] = useState<ProjectSettings>({
        colorize: true,
        translate: false,
        colorStyle: 'ANIME',
        customStylePrompt: '',
        targetLang: 'en',
        customLang: '',
        useCustomLang: false,
        resolution: 'HD',
        aiModel: 'FLASH' as 'FLASH' | 'PRO',
        seriesId: null,
        seriesName: '',
        importCharacters: true,
    });

    const userPlan = session?.user?.plan || 'FREE';
    const isProPlus = userPlan === 'PRO_PLUS';

    const selectedPages = extractedPages.filter(p => p.isSelected);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const prefs = readPreferences(localStorage);
        const defaults = getProjectDefaults(
            prefs,
            SUPPORTED_LANGUAGES.map(lang => lang.code)
        );
        setSettings(prev => ({
            ...prev,
            colorize: defaults.colorize,
            targetLang: defaults.targetLang,
            resolution: defaults.resolution,
            aiModel: defaults.aiModel,
        }));
    }, []);

    useEffect(() => {
        if (status !== 'authenticated') return;
        let isMounted = true;
        const loadSeries = async () => {
            setIsSeriesLoading(true);
            try {
                const response = await fetch('/api/series');
                if (!response.ok) return;
                const data = await response.json();
                if (!isMounted) return;
                setSeriesOptions(Array.isArray(data.series) ? data.series : []);
            } catch (err) {
                logger.warn('Failed to load series', err);
            } finally {
                if (isMounted) setIsSeriesLoading(false);
            }
        };

        loadSeries();
        return () => {
            isMounted = false;
        };
    }, [status]);

    useEffect(() => {
        if (settings.seriesId || settings.seriesName.trim() || !projectName.trim()) return;
        setSettings(prev => ({ ...prev, seriesName: projectName.trim() }));
    }, [projectName, settings.seriesId, settings.seriesName]);

    const getCreditsPerPageForSettings = () =>
        getCreditsPerPageForResolution(settings.resolution, settings.aiModel);

    const getEstimatedCost = () => selectedPages.length * getCreditsPerPageForSettings();

    const getEstimatedTimeMinutes = () => {
        if (selectedPages.length === 0 || (!settings.colorize && !settings.translate)) return 0;

        const baseSecondsPerPageMap: Record<string, number> = {
            HD_FLASH: 8,
            HD_PRO: 12,
            HD_PLUS_PRO: 18,
            FOUR_K_PRO: 26,
        };

        const key = `${settings.resolution}_${settings.aiModel}`;
        const baseSeconds = baseSecondsPerPageMap[key] ?? 10;
        const translateOnlySeconds = settings.aiModel === 'PRO' ? 8 : 5;

        const perPageSeconds = settings.colorize
            ? baseSeconds + (settings.translate ? 4 : 0)
            : translateOnlySeconds;

        const concurrency = settings.resolution === 'HD_PLUS' || settings.resolution === 'FOUR_K' ? 10 : 15;
        const batches = Math.ceil(selectedPages.length / concurrency);
        const totalSeconds = batches * perPageSeconds;

        return Math.max(1, Math.round(totalSeconds / 60));
    };

    const estimatedCost = getEstimatedCost();
    const estimatedMinutes = getEstimatedTimeMinutes();

    logger.debug('Wizard state', {
        status,
        hasUser: !!session?.user,
        credits: session?.user?.credits,
        isUnlimited: session?.user?.isUnlimited,
        estimatedCost,
        canAfford: session?.user ? (session.user.isUnlimited || (session.user.credits || 0) >= estimatedCost) : 'unknown'
    });

    const handleFilesChange = async (files: UploadedFile[]) => {
        setUploadedFiles(files);
        setError('');

        const validFiles = files.filter(f => f.status !== 'error');

        if (validFiles.length > 0) {
            setIsProcessing(true);
            const allPages: ExtractedPage[] = [];
            let pageCounter = 0;

            for (const file of validFiles) {
                try {
                    if (file.file.type === 'application/pdf') {
                        const result = await extractPagesFromPDF(file.file, { scale: 1.5, maxPages: 50 });

                        for (const page of result.pages) {
                            const preview = URL.createObjectURL(page.imageBlob);
                            allPages.push({
                                id: `${file.id}-${page.pageNumber}`,
                                pageNumber: ++pageCounter,
                                blob: page.imageBlob,
                                preview,
                                isSelected: true,
                            });
                        }
                    } else {
                        const preview = URL.createObjectURL(file.file);
                        allPages.push({
                            id: file.id,
                            pageNumber: ++pageCounter,
                            blob: file.file,
                            preview,
                            isSelected: true,
                        });
                    }
                } catch (err) {
                    logger.error('Failed to process upload', err);
                }
            }

            setExtractedPages(allPages);
            setIsProcessing(false);

            if (!projectName && validFiles[0]) {
                const name = validFiles[0].file.name.replace(/\.[^/.]+$/, '');
                setProjectName(name);
            }
        }
    };

    const togglePageSelection = (pageId: string) => {
        setExtractedPages(pages =>
            pages.map(p =>
                p.id === pageId ? { ...p, isSelected: !p.isSelected } : p
            )
        );
    };

    const selectAllPages = () => {
        setExtractedPages(pages => pages.map(p => ({ ...p, isSelected: true })));
    };

    const deselectAllPages = () => {
        setExtractedPages(pages => pages.map(p => ({ ...p, isSelected: false })));
    };

    const handleSubmit = async () => {
        if (selectedPages.length === 0) {
            setError(t('errorPage'));
            return;
        }

        // Credit Check
        if (session?.user) {
            const cost = getEstimatedCost();
            const { credits, isUnlimited } = session.user;

            if (!isUnlimited && credits < cost) {
                setError(t('errorCredits', { cost, credits }));
                return;
            }
        }

        setIsLoading(true);
        setError('');

        try {
            if (!settings.seriesId && !settings.seriesName.trim()) {
                setError(t('errorSeries'));
                setIsLoading(false);
                return;
            }

            const trimmedCustomLang = settings.customLang.trim();
            const resolvedTargetLang = settings.useCustomLang && trimmedCustomLang
                ? trimmedCustomLang
                : settings.targetLang;
            const resolvedSeriesName = settings.seriesName.trim();
            const projectRes = await fetch('/api/projects', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: projectName,
                    colorize: settings.colorize,
                    translate: settings.translate,
                    colorStyle: settings.colorStyle,
                    customStylePrompt: settings.colorStyle === 'CUSTOM' ? settings.customStylePrompt : undefined,
                    targetLang: resolvedTargetLang,
                    resolution: settings.resolution,
                    aiModel: settings.aiModel,
                    seriesId: settings.seriesId || undefined,
                    seriesName: settings.seriesId ? undefined : resolvedSeriesName || undefined,
                    importCharacters: settings.seriesId ? settings.importCharacters : false,
                }),
            });

            if (!projectRes.ok) {
                const data = await projectRes.json();
                throw new Error(data.error || t('errorCreate'));
            }

            const { project } = await projectRes.json();

            const formData = new FormData();
            for (const page of selectedPages) {
                const mimeType = page.blob.type;
                const extension = mimeType === 'image/jpeg'
                    ? 'jpg'
                    : mimeType === 'image/png'
                        ? 'png'
                        : mimeType === 'image/webp'
                            ? 'webp'
                            : mimeType === 'image/gif'
                                ? 'gif'
                                : 'png';
                formData.append('files', page.blob, `page-${page.pageNumber}.${extension}`);
            }

            const uploadRes = await fetch(`/api/projects/${project.id}`, {
                method: 'POST',
                body: formData,
            });

            if (!uploadRes.ok) {
                throw new Error(t('errorUpload'));
            }

            // Save character profiles if any were defined
            logger.debug('Character save started', { count: characters.length });

            if (characters.length > 0) {
                let savedCount = 0;
                let failedCount = 0;

                for (const char of characters) {
                    try {
                        const charRes = await fetch(`/api/projects/${project.id}/characters`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                name: char.name,
                                description: char.description,
                                hairColor: char.hairColor,
                                eyeColor: char.eyeColor,
                                skinTone: char.skinTone,
                                outfits: char.outfits,
                                features: char.features,
                                referenceImageUrl: char.referenceImageUrl,
                                sources: char.sources,
                                colorMeta: char.colorMeta,
                            }),
                        });

                        const charData = await charRes.json();

                        if (charRes.ok) {
                            logger.debug('Character saved', { name: char.name, profileId: charData.profile?.id });
                            savedCount++;
                        } else {
                            logger.error('Failed to save character', { name: char.name, error: charData.error });
                            failedCount++;
                        }
                    } catch (charErr) {
                        logger.error('Error saving character', { name: char.name, error: charErr });
                        failedCount++;
                    }
                }

                logger.debug('Character save summary', { savedCount, failedCount });
            }

            router.push(`/projects/${project.id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-8 relative">
            <MangaBackground />

            <div className="relative z-10 w-full max-w-4xl mx-auto">
                {step === 1 && <ProjectQuickGuide />}

                {/* Progress Steps */}
                <ProjectWizardProgress step={step} />

                {/* Error Display */}
                {error && (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center text-red-400 gap-3 animate-pulse">
                        <AlertCircle size={20} />
                        <span className="font-medium">{error}</span>
                    </div>
                )}

                {/* Step 1: Upload */}
                {step === 1 && (
                    <ProjectUploadStep
                        isProcessing={isProcessing}
                        extractedPages={extractedPages}
                        selectedPagesCount={selectedPages.length}
                        onFilesChange={handleFilesChange}
                        onTogglePage={togglePageSelection}
                        onSelectAll={selectAllPages}
                        onDeselectAll={deselectAllPages}
                        onCancel={() => router.back()}
                        onContinue={() => setStep(2)}
                    />
                )}

                {/* Step 2: Settings */}
                {step === 2 && (
                    <ProjectSettingsStep
                        projectName={projectName}
                        onProjectNameChange={setProjectName}
                        settings={settings}
                        setSettings={setSettings}
                        seriesOptions={seriesOptions}
                        isSeriesLoading={isSeriesLoading}
                        selectedPagesCount={selectedPages.length}
                        estimatedCredits={estimatedCost}
                        estimatedMinutes={estimatedMinutes}
                        userPlan={userPlan}
                        isProPlus={isProPlus}
                        onBack={() => setStep(1)}
                        onContinue={() => setStep(3)}
                    />
                )}

                {/* Step 3: Character Colors */}
                {step === 3 && (
                    <Card variant="glass" className="p-8 animate-in fade-in slide-in-from-right-8 duration-500 bg-card/60 border-border">
                        <CharacterWizardStep
                            projectId={tempProjectId || 'temp'}
                            onNext={(chars) => {
                                setCharacters(chars);
                                setStep(4);
                            }}
                            onSkip={() => setStep(4)}
                        />
                        <div className="flex justify-start pt-4 border-t border-border/50 mt-6">
                            <Button variant="ghost" onClick={() => setStep(2)} icon={ArrowLeft}>{t('back')}</Button>
                        </div>
                    </Card>
                )}

                {/* Step 4: Review */}
                {step === 4 && (
                    <ProjectReviewStep
                        projectName={projectName}
                        settings={settings}
                        selectedPagesCount={selectedPages.length}
                        creditsRequired={estimatedCost}
                        estimatedMinutes={estimatedMinutes}
                        userCredits={session?.user?.credits ?? null}
                        isUnlimited={session?.user?.isUnlimited ?? false}
                        isAuthenticated={!!session?.user}
                        isLoading={isLoading}
                        onBack={() => setStep(3)}
                        onSubmit={handleSubmit}
                        onGetCredits={() => router.push('/pricing')}
                        onSelectFewerPages={() => setStep(1)}
                    />
                )}
            </div>
        </div>
    );
}
