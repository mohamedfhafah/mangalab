'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button, Input } from '@/components/ui';
import { Sparkles, X, CheckCircle2, AlertCircle, Diamond } from 'lucide-react';
import { CharacterCard, CharacterProfileData } from './CharacterCard';
import { useTranslations } from 'next-intl';
import { ULTRA_ANALYSIS_CREDITS } from '@/lib/billing/pricing';

interface UltraAnalysisModalProps {
    projectId: string;
    onComplete: (profiles: CharacterProfileData[]) => void;
    onCancel: () => void;
}

type AnalysisStep = 'input' | 'analyzing' | 'results' | 'error';

export function UltraAnalysisModal({ projectId, onComplete, onCancel }: UltraAnalysisModalProps) {
    const t = useTranslations('characters.ultraModal');
    const tSearch = useTranslations('characters.search');
    const tUpload = useTranslations('projects.new.upload');
    const creditCost = ULTRA_ANALYSIS_CREDITS;
    const costLabel = t('costLabel', { count: creditCost });
    const [step, setStep] = useState<AnalysisStep>('input');
    const [mangaName, setMangaName] = useState('');
    const [textDescription, setTextDescription] = useState('');
    const [mediaType, setMediaType] = useState<'auto' | 'anime' | 'manga'>('auto');
    const [profiles, setProfiles] = useState<CharacterProfileData[]>([]);
    const [artStyle, setArtStyle] = useState('');
    const [confidence, setConfidence] = useState(0);
    const [saveErrors, setSaveErrors] = useState<Array<{ name: string; error: string }>>([]);
    const [error, setError] = useState('');
    const [progress, setProgress] = useState('');
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
            if (abortRef.current) {
                abortRef.current.abort();
                abortRef.current = null;
            }
        };
    }, []);

    const handleAnalyze = async () => {
        if (!mangaName.trim() && !textDescription.trim()) {
            setError(t('errorInput'));
            return;
        }

        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
        }

        const controller = new AbortController();
        abortRef.current = controller;

        setStep('analyzing');
        setError('');
        setSaveErrors([]);

        const steps = [
            t('steps.0'),
            t('steps.1'),
            t('steps.2'),
            t('steps.3'),
            t('steps.4'),
            t('steps.5'),
        ];

        let currentStep = 0;
        const clearProgress = () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
        intervalRef.current = setInterval(() => {
            if (currentStep < steps.length) {
                setProgress(steps[currentStep]);
                currentStep++;
            }
        }, 1500);

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/ultra-analysis`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    mangaName: mangaName.trim() || undefined,
                    textDescription: textDescription.trim() || undefined,
                    mediaType,
                }),
            });

            clearProgress();
            if (!isMountedRef.current) return;

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || t('errorInput'));
            }

            const parsedProfiles = Array.isArray(data.profiles) ? (data.profiles as CharacterProfileData[]) : [];
            setProfiles(parsedProfiles.map((p, i) => ({
                ...p,
                id: p.id || `ultra-${Date.now()}-${i}`
            })));
            setArtStyle(data.artStyle || '');
            setConfidence(data.confidence ?? 0.9);
            setSaveErrors(Array.isArray(data.saveErrors) ? data.saveErrors : []);
            setStep('results');
        } catch (err) {
            clearProgress();
            if (!isMountedRef.current) return;
            if (err instanceof DOMException && err.name === 'AbortError') return;
            setError(err instanceof Error ? err.message : t('errorInput'));
            setStep('error');
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
            }
        }
    };

    const handleConfirm = () => {
        onComplete(profiles);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-amber-500/10">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                            <Diamond className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-foreground">💎 {t('title')}</h2>
                            <p className="text-xs text-muted-foreground">{t('premium', { cost: costLabel })}</p>
                        </div>
                    </div>
                    <button
                        onClick={onCancel}
                        className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6">
                    {step === 'input' && (
                        <div className="space-y-6">
                            <div className="p-4 rounded-xl bg-gradient-to-r from-purple-500/5 via-pink-500/5 to-amber-500/5 border border-primary/20">
                                <h3 className="font-medium text-foreground mb-2">{t('whatYouGet')}</h3>
                                <ul className="text-sm text-muted-foreground space-y-1">
                                    {['0', '1', '2', '3', '4'].map(key => (
                                        <li key={key}>✓ {t(`features.${key}`)}</li>
                                    ))}
                                </ul>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">
                                        {t('mangaName')}
                                    </label>
                                    <Input
                                        value={mangaName}
                                        onChange={(e) => setMangaName(e.target.value)}
                                        placeholder={t('mangaPlaceholder')}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-muted-foreground">
                                        {tSearch('mediaType.label')}
                                    </label>
                                    <select
                                        value={mediaType}
                                        onChange={(e) => setMediaType(e.target.value as 'auto' | 'anime' | 'manga')}
                                        className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                                    >
                                        <option value="auto">{tSearch('mediaType.auto')}</option>
                                        <option value="anime">{tSearch('mediaType.anime')}</option>
                                        <option value="manga">{tSearch('mediaType.manga')}</option>
                                    </select>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">
                                        {t('description')}
                                    </label>
                                    <textarea
                                        value={textDescription}
                                        onChange={(e) => setTextDescription(e.target.value)}
                                        placeholder={t('descPlaceholder')}
                                        className="w-full h-20 px-3 py-2 bg-input border border-border rounded-lg text-sm resize-none"
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
                                    <AlertCircle size={16} />
                                    {error}
                                </div>
                            )}

                            <div className="flex justify-between items-center pt-4 border-t border-border">
                                <p className="text-sm text-muted-foreground">
                                    {t('costInfo', { count: creditCost })}
                                </p>
                                <div className="flex gap-3">
                                    <Button variant="ghost" onClick={onCancel}>
                                        {tUpload('cancel')}
                                    </Button>
                                    <Button
                                        variant="cosmic"
                                        onClick={handleAnalyze}
                                        className="bg-gradient-to-r from-purple-500 to-pink-500 border-0"
                                    >
                                        <Sparkles className="w-4 h-4 mr-2" />
                                        {t('start')}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {step === 'analyzing' && (
                        <div className="py-12 text-center space-y-6">
                            <div className="relative w-20 h-20 mx-auto">
                                <div className="absolute inset-0 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 animate-spin" style={{ animationDuration: '3s' }} />
                                <div className="absolute inset-1 rounded-full bg-card flex items-center justify-center">
                                    <Sparkles className="w-8 h-8 text-primary animate-pulse" />
                                </div>
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold text-foreground">{t('analyzing')}</h3>
                                <p className="text-sm text-muted-foreground mt-2 animate-pulse">{progress}</p>
                            </div>
                            <div className="flex justify-center gap-1">
                                {[0, 1, 2, 3, 4].map((i) => (
                                    <div
                                        key={i}
                                        className="w-2 h-2 rounded-full bg-primary animate-bounce"
                                        style={{ animationDelay: `${i * 0.1}s` }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}

                    {step === 'results' && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
                                        <CheckCircle2 className="w-5 h-5 text-green-500" />
                                    </div>
                                    <div>
                                        <h3 className="font-semibold text-foreground">{t('complete')}</h3>
                                        <p className="text-xs text-muted-foreground">
                                            {t('completeSubtitle', {
                                                count: profiles.length,
                                                confidence: Math.round(confidence * 100)
                                            })}
                                        </p>
                                    </div>
                                </div>
                                {artStyle && (
                                    <div className="px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                                        {artStyle}
                                    </div>
                                )}
                            </div>

                            <div className="grid gap-3 max-h-64 overflow-y-auto p-1">
                                {profiles.map((profile) => (
                                    <CharacterCard key={profile.id} character={profile} compact />
                                ))}
                            </div>

                            {saveErrors.length > 0 && (
                                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700">
                                    <div className="flex items-start gap-2">
                                        <AlertCircle className="mt-0.5 h-4 w-4 text-amber-500" />
                                        <div>
                                            <p className="font-medium">
                                                {t('saveErrorsTitle', { count: saveErrors.length })}
                                            </p>
                                            <p className="text-xs text-amber-700/80">{t('saveErrorsHint')}</p>
                                        </div>
                                    </div>
                                    <ul className="mt-2 space-y-1 text-xs">
                                        {saveErrors.map((entry, index) => (
                                            <li key={`${entry.name}-${index}`}>{entry.name}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="flex justify-end gap-3 pt-4 border-t border-border">
                                <Button variant="ghost" onClick={() => setStep('input')}>
                                    {t('reanalyze')}
                                </Button>
                                <Button variant="cosmic" onClick={handleConfirm}>
                                    {t('confirm')}
                                </Button>
                            </div>
                        </div>
                    )}

                    {step === 'error' && (
                        <div className="py-12 text-center space-y-6">
                            <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
                                <AlertCircle className="w-8 h-8 text-destructive" />
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold text-foreground">{t('failed')}</h3>
                                <p className="text-sm text-muted-foreground mt-2">{error}</p>
                            </div>
                            <div className="flex justify-center gap-3">
                                <Button variant="ghost" onClick={onCancel}>
                                    {tUpload('cancel')}
                                </Button>
                                <Button variant="outline" onClick={() => setStep('input')}>
                                    {t('tryAgain')}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default UltraAnalysisModal;
