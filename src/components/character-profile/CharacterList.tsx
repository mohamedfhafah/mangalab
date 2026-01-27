'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { buttonVariants } from '@/components/ui/Button';
import { Plus, RefreshCw, Users, AlertCircle, BookOpen, Sparkles, Palette } from 'lucide-react';
import { CharacterCard, CharacterProfileData } from './CharacterCard';
import { CharacterForm, CharacterFormData } from './CharacterForm';
import { CharacterLibraryPicker } from './CharacterLibraryPicker';
import { useTranslations } from 'next-intl';

interface CharacterListProps {
    projectId: string;
    seriesId?: string | null;
    onRecolorize?: () => void;
    hasColoredPages?: boolean;
}

type UnknownClusterSummary = {
    id: string;
    label: string | null;
    appearanceCount: number;
    sampleCropUrl: string | null;
};

type PaletteCandidate = {
    seriesCharacterId: string;
    variantId: string | null;
    characterName: string;
    variantName: string | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Array<{ name: string; primary: string; secondary?: string }>;
    confidence: number;
    referenceAssetId: string;
    referenceAssetUrl: string;
};

function PaletteChip({ color, label }: { color: string; label: string }) {
    return (
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            <span
                className="h-3 w-3 rounded-full border border-border/60"
                style={{ backgroundColor: color }}
            />
            <span>{label}</span>
        </div>
    );
}

export function CharacterList({ projectId, seriesId, onRecolorize, hasColoredPages = false }: CharacterListProps) {
    const tLibrary = useTranslations('characters.library');
    const tCard = useTranslations('characters.card');
    const tGrounding = useTranslations('characters.grounding');
    const tPalettes = useTranslations('characters.palettes');
    const tReview = useTranslations('characters.review');
    const paletteSeriesMissing = tPalettes('seriesMissing');
    const [characters, setCharacters] = useState<CharacterProfileData[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingChar, setEditingChar] = useState<CharacterProfileData | null>(null);
    const [formLoading, setFormLoading] = useState(false);
    const [error, setError] = useState('');
    const [hasChanges, setHasChanges] = useState(false);
    const [showLibraryPicker, setShowLibraryPicker] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [importNotice, setImportNotice] = useState('');
    const [clusters, setClusters] = useState<UnknownClusterSummary[]>([]);
    const [clustersLoading, setClustersLoading] = useState(true);
    const [clusterError, setClusterError] = useState('');
    const [clusterNotice, setClusterNotice] = useState('');
    const [promotingClusterId, setPromotingClusterId] = useState<string | null>(null);
    const [paletteCandidates, setPaletteCandidates] = useState<PaletteCandidate[]>([]);
    const [paletteLoading, setPaletteLoading] = useState(false);
    const [paletteHasRun, setPaletteHasRun] = useState(false);
    const [paletteError, setPaletteError] = useState('');
    const [paletteNotice, setPaletteNotice] = useState('');
    const [confirmingPaletteId, setConfirmingPaletteId] = useState<string | null>(null);
    const hasSeries = Boolean(seriesId);

    const fetchCharacters = useCallback(async () => {
        try {
            setIsLoading(true);
            const response = await fetch(`/api/projects/${projectId}/characters`);
            const data = await response.json();

            if (!response.ok) throw new Error(data.error);

            setCharacters(data.profiles || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load characters');
        } finally {
            setIsLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchCharacters();
    }, [fetchCharacters]);

    const fetchClusters = useCallback(async () => {
        if (!seriesId) {
            setClusters([]);
            setClusterError('');
            setClusterNotice(tGrounding('seriesMissing'));
            setClustersLoading(false);
            return;
        }
        try {
            setClustersLoading(true);
            setClusterError('');
            setClusterNotice('');
            const response = await fetch(`/api/projects/${projectId}/characters/unknown-clusters`);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || tGrounding('loadFailed'));
            }

            setClusters(data.clusters || []);
        } catch (err) {
            setClusterError(err instanceof Error ? err.message : tGrounding('loadFailed'));
        } finally {
            setClustersLoading(false);
        }
    }, [projectId, seriesId, tGrounding]);

    useEffect(() => {
        if (!seriesId) {
            if (paletteNotice !== paletteSeriesMissing) {
                setPaletteNotice(paletteSeriesMissing);
            }
            setPaletteError('');
            setPaletteCandidates([]);
            setPaletteHasRun(false);
            setPaletteLoading(false);
            return;
        }

        if (paletteNotice === paletteSeriesMissing) {
            setPaletteNotice('');
        }
    }, [paletteNotice, paletteSeriesMissing, seriesId]);

    useEffect(() => {
        fetchClusters();
    }, [fetchClusters]);

    const handleInferPalettes = useCallback(async () => {
        if (!seriesId) {
            setPaletteError('');
            setPaletteNotice(paletteSeriesMissing);
            setPaletteCandidates([]);
            setPaletteHasRun(false);
            return;
        }
        setPaletteLoading(true);
        setPaletteError('');
        setPaletteNotice('');
        try {
            const response = await fetch(`/api/projects/${projectId}/characters/palettes/infer`, {
                method: 'POST',
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || tPalettes('loadFailed'));
            }

            setPaletteCandidates(data.candidates || []);
            setPaletteHasRun(true);
        } catch (err) {
            setPaletteError(err instanceof Error ? err.message : tPalettes('loadFailed'));
        } finally {
            setPaletteLoading(false);
        }
    }, [projectId, seriesId, tPalettes]);

    const handleConfirmPalette = async (candidate: PaletteCandidate) => {
        setConfirmingPaletteId(candidate.referenceAssetId);
        setPaletteError('');
        setPaletteNotice('');

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/palettes/confirm`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    seriesCharacterId: candidate.seriesCharacterId,
                    variantId: candidate.variantId,
                    hairColor: candidate.hairColor,
                    eyeColor: candidate.eyeColor,
                    skinTone: candidate.skinTone,
                    outfits: candidate.outfits,
                    confidence: candidate.confidence,
                    referenceAssetId: candidate.referenceAssetId,
                }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || tPalettes('confirmFailed'));
            }

            setPaletteCandidates(prev => prev.filter(item => item.referenceAssetId !== candidate.referenceAssetId));
            setPaletteNotice(tPalettes('confirmSuccess', { name: candidate.characterName }));
        } catch (err) {
            setPaletteError(err instanceof Error ? err.message : tPalettes('confirmFailed'));
        } finally {
            setConfirmingPaletteId(null);
        }
    };

    const handleAdd = async (formData: CharacterFormData) => {
        setFormLoading(true);
        try {
            const response = await fetch(`/api/projects/${projectId}/characters`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            setCharacters(prev => [...prev, data.profile]);
            setShowForm(false);
            setHasChanges(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to add character');
        } finally {
            setFormLoading(false);
        }
    };

    const handleEdit = async (formData: CharacterFormData) => {
        if (!editingChar) return;

        setFormLoading(true);
        try {
            const response = await fetch(`/api/projects/${projectId}/characters/${editingChar.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            setCharacters(prev => prev.map(c => c.id === editingChar.id ? data.profile : c));
            setEditingChar(null);
            setHasChanges(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to update character');
        } finally {
            setFormLoading(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this character profile?')) return;

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/${id}`, {
                method: 'DELETE',
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error);
            }

            setCharacters(prev => prev.filter(c => c.id !== id));
            setHasChanges(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete character');
        }
    };

    const handleImportFromLibrary = async (selected: CharacterProfileData[]) => {
        if (selected.length === 0) {
            setShowLibraryPicker(false);
            return;
        }

        setIsImporting(true);
        setError('');
        setImportNotice('');

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/import`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ libraryIds: selected.map(item => item.id) }),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || tLibrary('importFailed'));

            if (data.created?.length) {
                setCharacters(prev => [...prev, ...data.created]);
                setHasChanges(true);
            }
            if (data.skipped?.length) {
                setImportNotice(tLibrary('importSkipped', { count: data.skipped.length }));
            }
            setShowLibraryPicker(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : tLibrary('importFailed'));
        } finally {
            setIsImporting(false);
        }
    };

    const handlePromoteCluster = async (clusterId: string) => {
        const name = prompt(tGrounding('promotePrompt'));
        if (!name || !name.trim()) return;

        setPromotingClusterId(clusterId);
        setClusterError('');
        setClusterNotice('');

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/unknown-clusters/${clusterId}/promote`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: name.trim() }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || tGrounding('promoteFailed'));
            }

            setClusterNotice(tGrounding('promoteSuccess', { name: name.trim() }));
            await fetchClusters();
        } catch (err) {
            setClusterError(err instanceof Error ? err.message : tGrounding('promoteFailed'));
        } finally {
            setPromotingClusterId(null);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-primary" />
                    <h3 className="font-semibold text-foreground">
                        Character Profiles ({characters.length})
                    </h3>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        href={`/projects/${projectId}/review`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                        <AlertCircle className="w-4 h-4 mr-1" />
                        {tReview('button')}
                    </Link>
                    <Button onClick={() => setShowLibraryPicker(true)} variant="outline" size="sm">
                        <BookOpen className="w-4 h-4 mr-1" />
                        {tLibrary('import')}
                    </Button>
                    <Button onClick={() => setShowForm(true)} variant="cosmic" size="sm">
                        <Plus className="w-4 h-4 mr-1" />
                        Add
                    </Button>
                </div>
            </div>

            {/* Re-colorize Warning */}
            {hasChanges && hasColoredPages && (
                <div className="flex items-center justify-between p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                        <AlertCircle className="w-4 h-4" />
                        <span className="text-sm">Profiles changed. Re-colorize pages for consistency.</span>
                    </div>
                    {onRecolorize && (
                        <Button onClick={onRecolorize} size="sm" variant="outline">
                            <RefreshCw className="w-4 h-4 mr-1" />
                            Re-colorize All
                        </Button>
                    )}
                </div>
            )}

            {/* Error */}
            {error && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                    {error}
                    <button onClick={() => setError('')} className="ml-2 underline">Dismiss</button>
                </div>
            )}

            {importNotice && (
                <div className="p-3 rounded-lg bg-muted/30 border border-border text-muted-foreground text-sm">
                    {importNotice}
                </div>
            )}

            {/* Character Grid */}
            {characters.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                    <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>No character profiles yet.</p>
                    <p className="text-sm">Add characters for consistent colorization.</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {characters.map(char => (
                        <CharacterCard
                            key={char.id}
                            character={char}
                            onEdit={(id) => setEditingChar(characters.find(c => c.id === id) || null)}
                            onDelete={handleDelete}
                        />
                    ))}
                </div>
            )}

            <div className="pt-4 border-t border-border/60 space-y-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Palette className="w-4 h-4 text-primary" />
                        <div className="text-sm font-semibold text-foreground">{tPalettes('title')}</div>
                    </div>
                    <Button
                        onClick={handleInferPalettes}
                        variant="outline"
                        size="sm"
                        isLoading={paletteLoading}
                        disabled={!hasSeries || paletteLoading}
                    >
                        <RefreshCw className="w-4 h-4 mr-1" />
                        {paletteCandidates.length ? tPalettes('refresh') : tPalettes('run')}
                    </Button>
                </div>
                <p className="text-xs text-muted-foreground">{tPalettes('subtitle')}</p>

                {paletteError && (
                    <div className="p-2 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                        {paletteError}
                    </div>
                )}
                {paletteNotice && (
                    <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs">
                        {paletteNotice}
                    </div>
                )}

                {paletteLoading ? (
                    <div className="flex items-center justify-center py-4">
                        <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary border-t-transparent" />
                    </div>
                ) : paletteCandidates.length === 0 ? (
                    <div className="py-4 text-xs text-muted-foreground">
                        {paletteHasRun ? tPalettes('empty') : tPalettes('emptyHint')}
                    </div>
                ) : (
                    <div className="space-y-2">
                        {paletteCandidates.map(candidate => {
                            const outfit = candidate.outfits?.[0];
                            const label = candidate.variantName
                                ? tPalettes('variantLabel', { name: candidate.characterName, variant: candidate.variantName })
                                : candidate.characterName;
                            return (
                                <div
                                    key={candidate.referenceAssetId}
                                    className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2"
                                >
                                    {candidate.referenceAssetUrl ? (
                                        <img
                                            src={candidate.referenceAssetUrl}
                                            alt={candidate.characterName}
                                            className="h-10 w-10 rounded-md object-cover border border-border/60"
                                        />
                                    ) : (
                                        <div className="h-10 w-10 rounded-md border border-border/60 bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">
                                            ?
                                        </div>
                                    )}
                                    <div className="flex-1">
                                        <div className="text-sm font-medium text-foreground">
                                            {label}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 mt-1">
                                            <PaletteChip color={candidate.hairColor} label={tCard('hair')} />
                                            <PaletteChip color={candidate.eyeColor} label={tCard('eyes')} />
                                            <PaletteChip color={candidate.skinTone} label={tCard('skin')} />
                                            {outfit?.primary && (
                                                <PaletteChip color={outfit.primary} label={tCard('outfit')} />
                                            )}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground mt-1">
                                            {tPalettes('confidence', { value: Math.round(candidate.confidence * 100) })}
                                        </div>
                                    </div>
                                    <Button
                                        onClick={() => handleConfirmPalette(candidate)}
                                        size="sm"
                                        variant="outline"
                                        isLoading={confirmingPaletteId === candidate.referenceAssetId}
                                    >
                                        {tPalettes('confirm')}
                                    </Button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="pt-4 border-t border-border/60 space-y-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-primary" />
                        <div className="text-sm font-semibold text-foreground">{tGrounding('unknownTitle')}</div>
                    </div>
                    <Button onClick={fetchClusters} variant="outline" size="sm" disabled={!hasSeries || clustersLoading}>
                        <RefreshCw className="w-4 h-4 mr-1" />
                        {tGrounding('refresh')}
                    </Button>
                </div>
                <p className="text-xs text-muted-foreground">{tGrounding('unknownSubtitle')}</p>

                {clusterError && (
                    <div className="p-2 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                        {clusterError}
                    </div>
                )}
                {clusterNotice && (
                    <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs">
                        {clusterNotice}
                    </div>
                )}

                {clustersLoading ? (
                    <div className="flex items-center justify-center py-4">
                        <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary border-t-transparent" />
                    </div>
                ) : clusters.length === 0 ? (
                    <div className="py-4 text-xs text-muted-foreground">
                        {tGrounding('unknownEmpty')}
                        <div>{tGrounding('unknownHint')}</div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {clusters.map(cluster => (
                            <div
                                key={cluster.id}
                                className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2"
                            >
                                {cluster.sampleCropUrl ? (
                                    <img
                                        src={cluster.sampleCropUrl}
                                        alt={cluster.label ?? tGrounding('unknownLabel')}
                                        className="h-10 w-10 rounded-md object-cover border border-border/60"
                                    />
                                ) : (
                                    <div className="h-10 w-10 rounded-md border border-border/60 bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">
                                        ?
                                    </div>
                                )}
                                <div className="flex-1">
                                    <div className="text-sm font-medium text-foreground">
                                        {cluster.label ?? tGrounding('unknownLabel')}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {tGrounding('unknownCount', { count: cluster.appearanceCount })}
                                    </div>
                                </div>
                                <Button
                                    onClick={() => handlePromoteCluster(cluster.id)}
                                    size="sm"
                                    variant="outline"
                                    isLoading={promotingClusterId === cluster.id}
                                >
                                    {tGrounding('promote')}
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Add Form Modal */}
            {showForm && (
                <CharacterForm
                    onSubmit={handleAdd}
                    onCancel={() => setShowForm(false)}
                    isLoading={formLoading}
                />
            )}

            {/* Edit Form Modal */}
            {editingChar && (
                <CharacterForm
                    initialData={editingChar}
                    onSubmit={handleEdit}
                    onCancel={() => setEditingChar(null)}
                    isLoading={formLoading}
                    title="Edit Character"
                />
            )}

            <CharacterLibraryPicker
                open={showLibraryPicker}
                onClose={() => setShowLibraryPicker(false)}
                onConfirm={handleImportFromLibrary}
                confirmLabel={isImporting ? tLibrary('importing') : tLibrary('confirm')}
                isLoading={isImporting}
            />
        </div>
    );
}

export default CharacterList;
