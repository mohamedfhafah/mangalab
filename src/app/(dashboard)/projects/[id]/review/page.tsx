'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { buttonVariants } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

type Box = {
    x: number;
    y: number;
    width: number;
    height: number;
    unit?: 'px' | 'ratio';
};

type PanelGeometry = {
    x: number;
    y: number;
    width: number;
    height: number;
    pageWidth?: number;
    pageHeight?: number;
    unit?: 'px' | 'ratio';
};

type ReviewAppearance = {
    id: string;
    appearanceIndex: number;
    bbox: Box;
    cropUrl?: string | null;
    confidence?: number | null;
    status: 'MATCHED' | 'REVIEW' | 'UNKNOWN';
    seriesCharacterId?: string | null;
    variantId?: string | null;
};

type ReviewPanel = {
    id: string;
    panelIndex: number;
    geometry: PanelGeometry;
    cropUrl?: string | null;
    page: {
        id: string;
        pageNumber: number;
        originalUrl: string;
    };
    appearances: ReviewAppearance[];
};

type SeriesCharacter = {
    id: string;
    name: string;
    variants: Array<{ id: string; name: string }>;
};

type DraftAssignment = {
    seriesCharacterId: string | null;
    variantId: string | null;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const normalizeBox = (bbox: Box, geometry: PanelGeometry | null): Box | null => {
    if (!bbox) return null;
    const unit = bbox.unit ?? geometry?.unit ?? 'ratio';

    if (unit === 'ratio') {
        return {
            x: clamp01(bbox.x),
            y: clamp01(bbox.y),
            width: clamp01(bbox.width),
            height: clamp01(bbox.height),
            unit: 'ratio',
        };
    }

    const baseWidth = geometry?.width ?? geometry?.pageWidth ?? 0;
    const baseHeight = geometry?.height ?? geometry?.pageHeight ?? 0;
    if (!baseWidth || !baseHeight) return null;

    return {
        x: clamp01(bbox.x / baseWidth),
        y: clamp01(bbox.y / baseHeight),
        width: clamp01(bbox.width / baseWidth),
        height: clamp01(bbox.height / baseHeight),
        unit: 'ratio',
    };
};

const STATUS_STYLES: Record<ReviewAppearance['status'], { badge: string; box: string }> = {
    MATCHED: {
        badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        box: 'border-emerald-400/80',
    },
    REVIEW: {
        badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        box: 'border-amber-400/80',
    },
    UNKNOWN: {
        badge: 'bg-muted text-muted-foreground border-border',
        box: 'border-border/70',
    },
};

export default function CharacterReviewPage() {
    const t = useTranslations('characters.review');
    const params = useParams();
    const projectId = typeof params.id === 'string' ? params.id : params.id?.[0];
    const projectPath = projectId ? `/projects/${projectId}` : '/projects';

    const [panels, setPanels] = useState<ReviewPanel[]>([]);
    const [characters, setCharacters] = useState<SeriesCharacter[]>([]);
    const [seriesId, setSeriesId] = useState<string | null>(null);
    const [drafts, setDrafts] = useState<Record<string, DraftAssignment>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const characterMap = useMemo(() => {
        return new Map(characters.map(character => [character.id, character]));
    }, [characters]);

    const fetchReviewData = useCallback(async () => {
        if (!projectId) return;
        setIsRefreshing(true);
        setError('');
        setNotice('');

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/review`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('loadFailed'));
            }
            setPanels(data.panels || []);
            setCharacters(data.characters || []);
            setSeriesId(data.seriesId ?? null);
            setDrafts({});
        } catch (err) {
            setError(err instanceof Error ? err.message : t('loadFailed'));
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [projectId, t]);

    useEffect(() => {
        fetchReviewData();
    }, [fetchReviewData]);

    const getDraft = (appearance: ReviewAppearance): DraftAssignment => {
        return drafts[appearance.id] ?? {
            seriesCharacterId: appearance.seriesCharacterId ?? null,
            variantId: appearance.variantId ?? null,
        };
    };

    const updateDraft = (appearanceId: string, next: DraftAssignment) => {
        setDrafts(prev => ({ ...prev, [appearanceId]: next }));
    };

    const handleCharacterChange = (appearance: ReviewAppearance, value: string) => {
        updateDraft(appearance.id, {
            seriesCharacterId: value || null,
            variantId: null,
        });
    };

    const handleVariantChange = (appearance: ReviewAppearance, value: string) => {
        const draft = getDraft(appearance);
        updateDraft(appearance.id, {
            seriesCharacterId: draft.seriesCharacterId,
            variantId: value || null,
        });
    };

    const handleSave = async (appearance: ReviewAppearance) => {
        if (!projectId) return;
        const draft = getDraft(appearance);
        setSavingId(appearance.id);
        setError('');
        setNotice('');

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/review`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    updates: [{
                        appearanceId: appearance.id,
                        seriesCharacterId: draft.seriesCharacterId,
                        variantId: draft.variantId,
                    }],
                }),
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('saveFailed'));
            }

            const nextStatus = draft.seriesCharacterId ? 'MATCHED' : 'UNKNOWN';
            setPanels(prev => prev
                .map(panel => ({
                    ...panel,
                    appearances: panel.appearances
                        .map(item => (item.id === appearance.id ? {
                            ...item,
                            seriesCharacterId: draft.seriesCharacterId,
                            variantId: draft.variantId,
                            status: nextStatus,
                        } : item))
                        .filter(item => item.status !== 'MATCHED'),
                }))
                .filter(panel => panel.appearances.length > 0)
            );

            setDrafts(prev => {
                const next = { ...prev };
                delete next[appearance.id];
                return next;
            });

            setNotice(t('saveSuccess'));
        } catch (err) {
            setError(err instanceof Error ? err.message : t('saveFailed'));
        } finally {
            setSavingId(null);
        }
    };

    const getAppearanceLabel = (appearance: ReviewAppearance) => {
        const draft = getDraft(appearance);
        if (!draft.seriesCharacterId) return t('unknownOption');
        const character = characterMap.get(draft.seriesCharacterId);
        if (!character) return t('unknownOption');
        if (!draft.variantId) return character.name;
        const variant = character.variants.find(item => item.id === draft.variantId);
        return variant ? `${character.name} · ${variant.name}` : character.name;
    };

    if (isLoading) {
        return (
            <div className="min-h-screen pt-24 flex flex-col items-center justify-center gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-muted-foreground font-medium">{t('loading')}</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
            <div className="flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-center md:justify-between">
                <div className="space-y-2">
                    <Link
                        href={projectPath}
                        className={buttonVariants({
                            variant: 'ghost',
                            className: 'gap-2 px-0 text-muted-foreground hover:text-foreground',
                        })}
                    >
                        <ArrowLeft className="w-4 h-4" />
                        {t('back')}
                    </Link>
                    <h1 className="text-3xl font-bold text-foreground">{t('title')}</h1>
                    <p className="text-muted-foreground">{t('subtitle')}</p>
                </div>
                <Button
                    onClick={fetchReviewData}
                    variant="outline"
                    size="sm"
                    isLoading={isRefreshing}
                >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    {t('refresh')}
                </Button>
            </div>

            {error && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {error}
                </div>
            )}
            {notice && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
                    {notice}
                </div>
            )}

            {seriesId === null && (
                <Card className="p-6 border border-amber-500/30 bg-amber-500/10 text-amber-600">
                    {t('seriesMissing')}
                </Card>
            )}

            {panels.length === 0 ? (
                <Card className="p-10 text-center space-y-2">
                    <div className="text-lg font-semibold">{t('emptyTitle')}</div>
                    <div className="text-sm text-muted-foreground">{t('emptyHint')}</div>
                </Card>
            ) : (
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {panels.map(panel => (
                        <div
                            key={panel.id}
                            className="rounded-2xl border border-border/60 bg-card/60 overflow-hidden shadow-xl"
                        >
                            <div className="relative aspect-[2/3] bg-muted">
                                <img
                                    src={panel.cropUrl ?? panel.page.originalUrl}
                                    alt={`Page ${panel.page.pageNumber}`}
                                    className="absolute inset-0 h-full w-full object-cover"
                                />
                                {panel.appearances.map(appearance => {
                                    const normalized = normalizeBox(appearance.bbox, panel.geometry);
                                    if (!normalized) return null;
                                    const styles = STATUS_STYLES[appearance.status];
                                    return (
                                        <div
                                            key={appearance.id}
                                            className={cn(
                                                "absolute border-2 rounded-md pointer-events-none",
                                                styles.box
                                            )}
                                            style={{
                                                left: `${normalized.x * 100}%`,
                                                top: `${normalized.y * 100}%`,
                                                width: `${normalized.width * 100}%`,
                                                height: `${normalized.height * 100}%`,
                                            }}
                                        >
                                            <div className="absolute -top-5 left-0 text-[10px] font-semibold text-white bg-black/70 px-1.5 py-0.5 rounded">
                                                {getAppearanceLabel(appearance)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="text-sm font-semibold text-foreground">
                                        {t('panelLabel', { page: panel.page.pageNumber, panel: panel.panelIndex + 1 })}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {t('appearanceCount', { count: panel.appearances.length })}
                                    </div>
                                </div>

                                {panel.appearances.map(appearance => {
                                    const draft = getDraft(appearance);
                                    const isDirty = (draft.seriesCharacterId ?? null) !== (appearance.seriesCharacterId ?? null)
                                        || (draft.variantId ?? null) !== (appearance.variantId ?? null);
                                    const styles = STATUS_STYLES[appearance.status];
                                    const character = draft.seriesCharacterId
                                        ? characterMap.get(draft.seriesCharacterId)
                                        : null;
                                    const variants = character?.variants ?? [];

                                    return (
                                        <div
                                            key={appearance.id}
                                            className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-3"
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="text-xs text-muted-foreground">
                                                    {t('appearanceLabel', { index: appearance.appearanceIndex + 1 })}
                                                </div>
                                                <div className={cn("text-[10px] uppercase px-2 py-0.5 rounded-full border", styles.badge)}>
                                                    {t(`status.${appearance.status}`)}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3">
                                                {appearance.cropUrl ? (
                                                    <img
                                                        src={appearance.cropUrl}
                                                        alt={getAppearanceLabel(appearance)}
                                                        className="h-12 w-12 rounded-lg object-cover border border-border/60"
                                                    />
                                                ) : (
                                                    <div className="h-12 w-12 rounded-lg bg-muted/60 border border-border/60 flex items-center justify-center text-xs text-muted-foreground">
                                                        ?
                                                    </div>
                                                )}
                                                <div className="flex-1 space-y-2">
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <label className="block text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                                                                {t('character')}
                                                            </label>
                                                            <select
                                                                value={draft.seriesCharacterId ?? ''}
                                                                onChange={(event) => handleCharacterChange(appearance, event.target.value)}
                                                                className="w-full bg-background border border-border/60 text-foreground rounded-lg px-2 py-1 text-xs focus:ring-2 focus:ring-primary/40 focus:border-transparent"
                                                            >
                                                                <option value="">{t('unknownOption')}</option>
                                                                {characters.map(characterItem => (
                                                                    <option key={characterItem.id} value={characterItem.id}>
                                                                        {characterItem.name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                                                                {t('variant')}
                                                            </label>
                                                            <select
                                                                value={draft.variantId ?? ''}
                                                                onChange={(event) => handleVariantChange(appearance, event.target.value)}
                                                                className="w-full bg-background border border-border/60 text-foreground rounded-lg px-2 py-1 text-xs focus:ring-2 focus:ring-primary/40 focus:border-transparent disabled:opacity-60"
                                                                disabled={!draft.seriesCharacterId || variants.length === 0}
                                                            >
                                                                <option value="">{t('noVariant')}</option>
                                                                {variants.map(variant => (
                                                                    <option key={variant.id} value={variant.id}>
                                                                        {variant.name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        {t('confidence', { value: Math.round((appearance.confidence ?? 0) * 100) })}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-end">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => handleSave(appearance)}
                                                    disabled={!isDirty || savingId === appearance.id}
                                                    isLoading={savingId === appearance.id}
                                                >
                                                    {t('save')}
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
