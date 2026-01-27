'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button, Card, Input } from '@/components/ui';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations } from 'next-intl';
import { DEFAULT_COLOR, DEFAULT_SKIN_TONE, normalizeOutfits } from '@/lib/characters/character-profile';
import {
    Plus,
    Sparkles,
    Library,
    Users,
    Palette as PaletteIcon,
    Image as ImageIcon,
    Pencil,
    Trash2,
    RefreshCw,
    ChevronDown,
    ChevronRight,
    Upload,
    X,
} from 'lucide-react';

const logger = createLogger('series-page');
const PALETTE_REVIEW_THRESHOLD = 0.7;

type SeriesSummary = {
    id: string;
    name: string;
    projectCount: number;
    updatedAt: string;
};

type CharacterPalette = {
    id: string;
    label?: string | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: unknown;
    confidence?: number | null;
    source?: string | null;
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
    source: string;
    referenceAssetId: string;
    referenceAssetUrl: string;
};

type ReferenceAsset = {
    id: string;
    imageUrl: string;
    label?: string | null;
    confidence?: number | null;
    seriesCharacterId?: string | null;
    variantId?: string | null;
};

type CharacterVariant = {
    id: string;
    name: string;
    notes?: string | null;
    palettes: CharacterPalette[];
    references: ReferenceAsset[];
};

type SeriesCharacter = {
    id: string;
    name: string;
    description?: string | null;
    aliases: string[];
    features?: string | null;
    palettes: CharacterPalette[];
    references: ReferenceAsset[];
    variants: CharacterVariant[];
};

type SeriesDetail = {
    id: string;
    name: string;
    updatedAt: string;
    characters: SeriesCharacter[];
    unassignedReferences: ReferenceAsset[];
};

type BootstrapSummary = {
    query: string | null;
    sources: string[];
    characters: number;
    references: number;
    palettes: number;
    embeddings: number;
    profiles: number;
};

type BootstrapStatus = {
    enabled: boolean;
    status: string;
    summary: BootstrapSummary;
    canRetry: boolean;
    job: {
        id: string;
        status: string;
        createdAt: string;
        startedAt: string | null;
        completedAt: string | null;
        lastError: string | null;
    } | null;
};

type CharacterDraft = {
    name: string;
    description: string;
    aliases: string;
    features: string;
};

type VariantDraft = {
    name: string;
    notes: string;
};

type PaletteDraft = {
    label: string;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfitName: string;
    outfitPrimary: string;
    outfitSecondary: string;
};

type PaletteStatus = 'ok' | 'missing' | 'low';

type PaletteContext = {
    characterId: string;
    variantId: string | null;
    palette: CharacterPalette | null;
    suggestion?: PaletteCandidate | null;
};

const getPaletteStatus = (palettes: CharacterPalette[]): PaletteStatus => {
    if (!palettes || palettes.length === 0) return 'missing';
    const confidences = palettes
        .map(palette => palette.confidence)
        .filter((value): value is number => typeof value === 'number');
    if (confidences.length === 0) return 'ok';
    const best = Math.max(...confidences);
    return best < PALETTE_REVIEW_THRESHOLD ? 'low' : 'ok';
};

const makePaletteKey = (characterId: string, variantId: string | null) => (
    `${characterId}:${variantId ?? 'base'}`
);

function ColorSwatch({ color, label }: { color: string; label: string }) {
    return (
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground">
            <span
                className="h-3 w-3 rounded-full border border-border/60"
                style={{ backgroundColor: color }}
            />
            <span>{label}</span>
        </div>
    );
}

function ModalShell({
    open,
    title,
    onClose,
    children,
    footer,
}: {
    open: boolean;
    title: string;
    onClose: () => void;
    children: React.ReactNode;
    footer?: React.ReactNode;
}) {
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <Card className="w-full max-w-2xl p-0 bg-card border-border shadow-2xl">
                <div className="flex items-center justify-between px-6 py-4 border-b border-border">
                    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>
                <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
                    {children}
                </div>
                {footer && (
                    <div className="flex justify-end gap-3 px-6 py-4 border-t border-border">
                        {footer}
                    </div>
                )}
            </Card>
        </div>
    );
}

function SeriesCharacterModal({
    open,
    initial,
    onClose,
    onSave,
    isSaving,
}: {
    open: boolean;
    initial: SeriesCharacter | null;
    onClose: () => void;
    onSave: (data: CharacterDraft) => void;
    isSaving: boolean;
}) {
    const t = useTranslations('series');
    const [form, setForm] = useState<CharacterDraft>({
        name: '',
        description: '',
        aliases: '',
        features: '',
    });
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        queueMicrotask(() => {
            setForm({
                name: initial?.name ?? '',
                description: initial?.description ?? '',
                aliases: initial?.aliases?.join(', ') ?? '',
                features: initial?.features ?? '',
            });
            setError('');
        });
    }, [open, initial]);

    const handleSave = () => {
        if (!form.name.trim()) {
            setError(t('form.nameRequired'));
            return;
        }
        onSave({
            name: form.name.trim(),
            description: form.description,
            aliases: form.aliases,
            features: form.features,
        });
    };

    return (
        <ModalShell
            open={open}
            title={initial ? t('characters.editTitle') : t('characters.addTitle')}
            onClose={onClose}
            footer={(
                <>
                    <Button variant="ghost" onClick={onClose} disabled={isSaving}>
                        {t('actions.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleSave} isLoading={isSaving}>
                        {initial ? t('actions.update') : t('actions.save')}
                    </Button>
                </>
            )}
        >
            {error && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {error}
                </div>
            )}
            <Input
                label={t('form.name')}
                value={form.name}
                onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder={t('form.namePlaceholder')}
            />
            <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">{t('form.description')}</label>
                <textarea
                    value={form.description}
                    onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground min-h-[80px]"
                    placeholder={t('form.descriptionPlaceholder')}
                />
            </div>
            <Input
                label={t('form.aliases')}
                value={form.aliases}
                onChange={(e) => setForm(prev => ({ ...prev, aliases: e.target.value }))}
                placeholder={t('form.aliasesPlaceholder')}
                hint={t('form.aliasesHint')}
            />
            <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">{t('form.features')}</label>
                <textarea
                    value={form.features}
                    onChange={(e) => setForm(prev => ({ ...prev, features: e.target.value }))}
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground min-h-[80px]"
                    placeholder={t('form.featuresPlaceholder')}
                />
            </div>
        </ModalShell>
    );
}

function VariantModal({
    open,
    initial,
    onClose,
    onSave,
    isSaving,
}: {
    open: boolean;
    initial: CharacterVariant | null;
    onClose: () => void;
    onSave: (data: VariantDraft) => void;
    isSaving: boolean;
}) {
    const t = useTranslations('series');
    const [form, setForm] = useState<VariantDraft>({ name: '', notes: '' });
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        queueMicrotask(() => {
            setForm({
                name: initial?.name ?? '',
                notes: initial?.notes ?? '',
            });
            setError('');
        });
    }, [open, initial]);

    const handleSave = () => {
        if (!form.name.trim()) {
            setError(t('variants.nameRequired'));
            return;
        }
        onSave({ name: form.name.trim(), notes: form.notes });
    };

    return (
        <ModalShell
            open={open}
            title={initial ? t('variants.editTitle') : t('variants.addTitle')}
            onClose={onClose}
            footer={(
                <>
                    <Button variant="ghost" onClick={onClose} disabled={isSaving}>
                        {t('actions.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleSave} isLoading={isSaving}>
                        {initial ? t('actions.update') : t('actions.save')}
                    </Button>
                </>
            )}
        >
            {error && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {error}
                </div>
            )}
            <Input
                label={t('variants.name')}
                value={form.name}
                onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder={t('variants.namePlaceholder')}
            />
            <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">{t('variants.notes')}</label>
                <textarea
                    value={form.notes}
                    onChange={(e) => setForm(prev => ({ ...prev, notes: e.target.value }))}
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground min-h-[80px]"
                    placeholder={t('variants.notesPlaceholder')}
                />
            </div>
        </ModalShell>
    );
}

function ColorField({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (next: string) => void;
}) {
    return (
        <div className="flex items-center gap-3">
            <div className="w-24 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {label}
            </div>
            <input
                type="color"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="h-9 w-9 rounded border border-border bg-transparent"
            />
            <input
                type="text"
                value={value.toUpperCase()}
                onChange={(event) => onChange(event.target.value)}
                className="flex-1 rounded-md border border-border bg-input px-3 py-2 text-xs font-mono uppercase text-foreground"
            />
        </div>
    );
}

function PaletteModal({
    open,
    initial,
    prefill,
    onClose,
    onSave,
    isSaving,
}: {
    open: boolean;
    initial: CharacterPalette | null;
    prefill?: PaletteDraft | null;
    onClose: () => void;
    onSave: (data: PaletteDraft) => void;
    isSaving: boolean;
}) {
    const t = useTranslations('series');
    const [form, setForm] = useState<PaletteDraft>({
        label: '',
        hairColor: DEFAULT_COLOR,
        eyeColor: DEFAULT_COLOR,
        skinTone: DEFAULT_SKIN_TONE,
        outfitName: 'Default',
        outfitPrimary: DEFAULT_COLOR,
        outfitSecondary: '',
    });

    useEffect(() => {
        if (!open) return;
        queueMicrotask(() => {
            if (initial) {
                const outfits = normalizeOutfits(initial.outfits);
                const outfit = outfits[0] || { name: 'Default', primary: DEFAULT_COLOR };
                setForm({
                    label: initial.label ?? '',
                    hairColor: initial.hairColor ?? DEFAULT_COLOR,
                    eyeColor: initial.eyeColor ?? DEFAULT_COLOR,
                    skinTone: initial.skinTone ?? DEFAULT_SKIN_TONE,
                    outfitName: outfit.name || 'Default',
                    outfitPrimary: outfit.primary || DEFAULT_COLOR,
                    outfitSecondary: outfit.secondary || '',
                });
                return;
            }
            if (prefill) {
                setForm(prefill);
                return;
            }
            setForm({
                label: '',
                hairColor: DEFAULT_COLOR,
                eyeColor: DEFAULT_COLOR,
                skinTone: DEFAULT_SKIN_TONE,
                outfitName: 'Default',
                outfitPrimary: DEFAULT_COLOR,
                outfitSecondary: '',
            });
        });
    }, [open, initial, prefill]);

    const handleSave = () => {
        onSave({
            label: form.label,
            hairColor: form.hairColor,
            eyeColor: form.eyeColor,
            skinTone: form.skinTone,
            outfitName: form.outfitName,
            outfitPrimary: form.outfitPrimary,
            outfitSecondary: form.outfitSecondary,
        });
    };

    return (
        <ModalShell
            open={open}
            title={initial ? t('palettes.editTitle') : t('palettes.addTitle')}
            onClose={onClose}
            footer={(
                <>
                    <Button variant="ghost" onClick={onClose} disabled={isSaving}>
                        {t('actions.cancel')}
                    </Button>
                    <Button variant="primary" onClick={handleSave} isLoading={isSaving}>
                        {initial ? t('actions.update') : t('actions.save')}
                    </Button>
                </>
            )}
        >
            <Input
                label={t('palettes.label')}
                value={form.label}
                onChange={(e) => setForm(prev => ({ ...prev, label: e.target.value }))}
                placeholder={t('palettes.labelPlaceholder')}
            />
            <ColorField
                label={t('palettes.hair')}
                value={form.hairColor}
                onChange={(value) => setForm(prev => ({ ...prev, hairColor: value }))}
            />
            <ColorField
                label={t('palettes.eyes')}
                value={form.eyeColor}
                onChange={(value) => setForm(prev => ({ ...prev, eyeColor: value }))}
            />
            <ColorField
                label={t('palettes.skin')}
                value={form.skinTone}
                onChange={(value) => setForm(prev => ({ ...prev, skinTone: value }))}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                    label={t('palettes.outfitName')}
                    value={form.outfitName}
                    onChange={(e) => setForm(prev => ({ ...prev, outfitName: e.target.value }))}
                />
                <Input
                    label={t('palettes.outfitSecondary')}
                    value={form.outfitSecondary}
                    onChange={(e) => setForm(prev => ({ ...prev, outfitSecondary: e.target.value }))}
                />
            </div>
            <ColorField
                label={t('palettes.outfitPrimary')}
                value={form.outfitPrimary}
                onChange={(value) => setForm(prev => ({ ...prev, outfitPrimary: value }))}
            />
        </ModalShell>
    );
}

function ReferenceUploader({
    label,
    onUpload,
    isUploading,
    disabled,
}: {
    label: string;
    onUpload: (files: FileList) => void;
    isUploading: boolean;
    disabled?: boolean;
}) {
    const inputRef = useRef<HTMLInputElement | null>(null);

    const handleClick = () => {
        inputRef.current?.click();
    };

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!event.target.files || event.target.files.length === 0) return;
        onUpload(event.target.files);
        event.target.value = '';
    };

    return (
        <>
            <input
                ref={inputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleChange}
            />
            <Button
                variant="outline"
                size="sm"
                onClick={handleClick}
                isLoading={isUploading}
                disabled={disabled}
            >
                <Upload size={14} className="mr-1" />
                {label}
            </Button>
        </>
    );
}

export default function SeriesPage() {
    const t = useTranslations('series');
    const tCard = useTranslations('characters.card');
    const { status } = useSession();
    const router = useRouter();

    const [seriesList, setSeriesList] = useState<SeriesSummary[]>([]);
    const [seriesLoading, setSeriesLoading] = useState(true);
    const [seriesError, setSeriesError] = useState('');
    const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
    const [seriesDetail, setSeriesDetail] = useState<SeriesDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState('');
    const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus | null>(null);
    const [bootstrapLoading, setBootstrapLoading] = useState(false);
    const [bootstrapError, setBootstrapError] = useState('');
    const [bootstrapRetrying, setBootstrapRetrying] = useState(false);
    const [newSeriesName, setNewSeriesName] = useState('');
    const [creatingSeries, setCreatingSeries] = useState(false);
    const [expandedCharacterId, setExpandedCharacterId] = useState<string | null>(null);

    const [characterModalOpen, setCharacterModalOpen] = useState(false);
    const [editingCharacter, setEditingCharacter] = useState<SeriesCharacter | null>(null);
    const [characterSaving, setCharacterSaving] = useState(false);

    const [variantModalOpen, setVariantModalOpen] = useState(false);
    const [variantContext, setVariantContext] = useState<{ characterId: string; variant: CharacterVariant | null } | null>(null);
    const [variantSaving, setVariantSaving] = useState(false);

    const [paletteModalOpen, setPaletteModalOpen] = useState(false);
    const [paletteContext, setPaletteContext] = useState<PaletteContext | null>(null);
    const [paletteSaving, setPaletteSaving] = useState(false);
    const [paletteSuggestions, setPaletteSuggestions] = useState<PaletteCandidate[]>([]);
    const [paletteSuggesting, setPaletteSuggesting] = useState(false);

    const [confirmTarget, setConfirmTarget] = useState<{
        type: 'character' | 'variant' | 'palette' | 'reference';
        id: string;
        characterId?: string;
        name?: string;
        variantId?: string;
    } | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);

    const [actionError, setActionError] = useState('');
    const [actionNotice, setActionNotice] = useState('');

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        }
    }, [status, router]);

    const fetchSeriesList = useCallback(async () => {
        setSeriesLoading(true);
        setSeriesError('');
        try {
            const response = await fetch('/api/series');
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('errors.loadSeries'));
            }
            const list = Array.isArray(data.series) ? data.series : [];
            setSeriesList(list);
            if (!selectedSeriesId || !list.some((series: SeriesSummary) => series.id === selectedSeriesId)) {
                setSelectedSeriesId(list[0]?.id ?? null);
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : t('errors.loadSeries');
            setSeriesError(message);
            logger.error(message, error);
        } finally {
            setSeriesLoading(false);
        }
    }, [selectedSeriesId, t]);

    const fetchSeriesDetail = useCallback(async (seriesId: string) => {
        setDetailLoading(true);
        setDetailError('');
        try {
            const response = await fetch(`/api/series/${seriesId}`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('errors.loadSeriesDetail'));
            }
            setSeriesDetail(data.series);
        } catch (error) {
            const message = error instanceof Error ? error.message : t('errors.loadSeriesDetail');
            setDetailError(message);
            logger.error(message, error);
        } finally {
            setDetailLoading(false);
        }
    }, [t]);

    const fetchBootstrapStatus = useCallback(async (seriesId: string) => {
        setBootstrapLoading(true);
        setBootstrapError('');
        try {
            const response = await fetch(`/api/series/${seriesId}/bootstrap`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('errors.loadSeriesDetail'));
            }
            setBootstrapStatus(data as BootstrapStatus);
        } catch (error) {
            const message = error instanceof Error ? error.message : t('errors.loadSeriesDetail');
            setBootstrapError(message);
            logger.error(message, error);
        } finally {
            setBootstrapLoading(false);
        }
    }, [t]);

    useEffect(() => {
        fetchSeriesList();
    }, [fetchSeriesList]);

    useEffect(() => {
        if (selectedSeriesId) {
            setPaletteSuggestions([]);
            fetchSeriesDetail(selectedSeriesId);
            fetchBootstrapStatus(selectedSeriesId);
        } else {
            setSeriesDetail(null);
            setBootstrapStatus(null);
        }
    }, [selectedSeriesId, fetchSeriesDetail, fetchBootstrapStatus]);

    const resetNotices = () => {
        setActionError('');
        setActionNotice('');
    };

    const suggestionMap = useMemo(() => {
        const map = new Map<string, PaletteCandidate>();
        for (const candidate of paletteSuggestions) {
            map.set(makePaletteKey(candidate.seriesCharacterId, candidate.variantId), candidate);
        }
        return map;
    }, [paletteSuggestions]);

    const buildDraftFromCandidate = useCallback((candidate: PaletteCandidate): PaletteDraft => {
        const outfits = normalizeOutfits(candidate.outfits);
        const outfit = outfits[0] || { name: 'Default', primary: candidate.hairColor };
        return {
            label: candidate.variantName ?? '',
            hairColor: candidate.hairColor,
            eyeColor: candidate.eyeColor,
            skinTone: candidate.skinTone,
            outfitName: outfit.name || 'Default',
            outfitPrimary: outfit.primary || candidate.hairColor,
            outfitSecondary: outfit.secondary || '',
        };
    }, []);

    const palettePrefill = useMemo(() => {
        if (!paletteContext || paletteContext.palette || !paletteContext.suggestion) return null;
        return buildDraftFromCandidate(paletteContext.suggestion);
    }, [paletteContext, buildDraftFromCandidate]);

    const handleCreateSeries = async () => {
        const name = newSeriesName.trim();
        if (!name) return;
        setCreatingSeries(true);
        resetNotices();
        try {
            const response = await fetch('/api/series', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name }),
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || t('errors.createSeries'));
            }
            setNewSeriesName('');
            await fetchSeriesList();
            setSelectedSeriesId(data.series?.id ?? null);
            setActionNotice(t('notices.seriesCreated'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.createSeries'));
        } finally {
            setCreatingSeries(false);
        }
    };

    const handleBootstrapRetry = async () => {
        if (!selectedSeriesId) return;
        setBootstrapRetrying(true);
        resetNotices();
        try {
            const response = await fetch(`/api/series/${selectedSeriesId}/bootstrap`, {
                method: 'POST',
            });
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.loadSeriesDetail'));
            }
            setActionNotice(t('bootstrap.queuedNotice'));
            await fetchBootstrapStatus(selectedSeriesId);
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.loadSeriesDetail'));
        } finally {
            setBootstrapRetrying(false);
        }
    };

    const parseAliases = (aliases: string) => aliases
        .split(',')
        .map(alias => alias.trim())
        .filter(Boolean);

    const handleSaveCharacter = async (data: CharacterDraft) => {
        if (!selectedSeriesId) return;
        setCharacterSaving(true);
        resetNotices();
        try {
            const payload = {
                name: data.name,
                description: data.description || null,
                aliases: parseAliases(data.aliases),
                features: data.features || null,
            };

            const response = await fetch(
                editingCharacter
                    ? `/api/series/${selectedSeriesId}/characters/${editingCharacter.id}`
                    : `/api/series/${selectedSeriesId}/characters`,
                {
                    method: editingCharacter ? 'PATCH' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                }
            );
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.saveCharacter'));
            }
            setCharacterModalOpen(false);
            setEditingCharacter(null);
            await fetchSeriesDetail(selectedSeriesId);
            setActionNotice(t('notices.characterSaved'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.saveCharacter'));
        } finally {
            setCharacterSaving(false);
        }
    };

    const handleSaveVariant = async (data: VariantDraft) => {
        if (!selectedSeriesId || !variantContext) return;
        setVariantSaving(true);
        resetNotices();
        try {
            const response = await fetch(
                variantContext.variant
                    ? `/api/series/${selectedSeriesId}/characters/${variantContext.characterId}/variants/${variantContext.variant.id}`
                    : `/api/series/${selectedSeriesId}/characters/${variantContext.characterId}/variants`,
                {
                    method: variantContext.variant ? 'PATCH' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: data.name,
                        notes: data.notes || null,
                    }),
                }
            );
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.saveVariant'));
            }
            setVariantModalOpen(false);
            setVariantContext(null);
            await fetchSeriesDetail(selectedSeriesId);
            setActionNotice(t('notices.variantSaved'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.saveVariant'));
        } finally {
            setVariantSaving(false);
        }
    };

    const handleSavePalette = async (data: PaletteDraft) => {
        if (!selectedSeriesId || !paletteContext) return;
        setPaletteSaving(true);
        resetNotices();
        try {
            const outfit = {
                name: data.outfitName || 'Default',
                primary: data.outfitPrimary,
                ...(data.outfitSecondary ? { secondary: data.outfitSecondary } : {}),
            };
            const payload: Record<string, unknown> = {
                label: data.label || null,
                hairColor: data.hairColor,
                eyeColor: data.eyeColor,
                skinTone: data.skinTone,
                outfits: [outfit],
            };
            if (paletteContext.suggestion) {
                payload.confidence = paletteContext.suggestion.confidence;
                payload.source = paletteContext.suggestion.source;
                payload.meta = {
                    referenceAssetId: paletteContext.suggestion.referenceAssetId,
                    referenceAssetUrl: paletteContext.suggestion.referenceAssetUrl,
                };
            }

            const response = await fetch(
                paletteContext.palette
                    ? `/api/series/${selectedSeriesId}/palettes/${paletteContext.palette.id}`
                    : `/api/series/${selectedSeriesId}/palettes`,
                {
                    method: paletteContext.palette ? 'PATCH' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(
                        paletteContext.palette
                            ? payload
                            : {
                                seriesCharacterId: paletteContext.characterId,
                                variantId: paletteContext.variantId,
                                palette: payload,
                            }
                    ),
                }
            );
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.savePalette'));
            }
            setPaletteModalOpen(false);
            setPaletteContext(null);
            await fetchSeriesDetail(selectedSeriesId);
            setActionNotice(t('notices.paletteSaved'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.savePalette'));
        } finally {
            setPaletteSaving(false);
        }
    };

    const handleLoadPaletteSuggestions = async () => {
        if (!selectedSeriesId) return;
        setPaletteSuggesting(true);
        resetNotices();
        try {
            const response = await fetch(`/api/series/${selectedSeriesId}/palettes/infer`, {
                method: 'POST',
            });
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.loadPaletteSuggestions'));
            }
            setPaletteSuggestions(body.candidates || []);
            setActionNotice(t('notices.paletteSuggestions'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.loadPaletteSuggestions'));
        } finally {
            setPaletteSuggesting(false);
        }
    };

    const handleUploadReference = async (
        files: FileList,
        characterId?: string,
        variantId?: string
    ) => {
        if (!selectedSeriesId || files.length === 0) return;
        const targetKey = variantId ? `variant:${variantId}` : characterId ? `character:${characterId}` : 'series';
        setUploadingTarget(targetKey);
        resetNotices();
        try {
            const formData = new FormData();
            Array.from(files).forEach(file => formData.append('files', file));
            if (characterId) {
                formData.append('seriesCharacterId', characterId);
            }
            if (variantId) {
                formData.append('variantId', variantId);
            }

            const response = await fetch(`/api/series/${selectedSeriesId}/references`, {
                method: 'POST',
                body: formData,
            });
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.uploadReference'));
            }
            await fetchSeriesDetail(selectedSeriesId);
            setActionNotice(t('notices.referenceUploaded'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.uploadReference'));
        } finally {
            setUploadingTarget(null);
        }
    };

    const handleDelete = async () => {
        if (!selectedSeriesId || !confirmTarget) return;
        setDeleteLoading(true);
        resetNotices();
        try {
            let endpoint = '';
            if (confirmTarget.type === 'character') {
                endpoint = `/api/series/${selectedSeriesId}/characters/${confirmTarget.id}`;
            } else if (confirmTarget.type === 'variant') {
                endpoint = `/api/series/${selectedSeriesId}/characters/${confirmTarget.characterId}/variants/${confirmTarget.id}`;
            } else if (confirmTarget.type === 'palette') {
                endpoint = `/api/series/${selectedSeriesId}/palettes/${confirmTarget.id}`;
            } else if (confirmTarget.type === 'reference') {
                endpoint = `/api/series/${selectedSeriesId}/references/${confirmTarget.id}`;
            }

            const response = await fetch(endpoint, { method: 'DELETE' });
            const body = await response.json();
            if (!response.ok) {
                throw new Error(body.error || t('errors.deleteFailed'));
            }
            setConfirmTarget(null);
            await fetchSeriesDetail(selectedSeriesId);
            setActionNotice(t('notices.deleteSuccess'));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : t('errors.deleteFailed'));
        } finally {
            setDeleteLoading(false);
        }
    };

    const isSeriesEmpty = !seriesList.length && !seriesLoading;
    const selectedSeries = useMemo(() => seriesList.find(item => item.id === selectedSeriesId) ?? null, [seriesList, selectedSeriesId]);
    const bootstrapStatusLabel = useMemo<Record<string, string>>(() => ({
        idle: t('bootstrap.statusIdle'),
        queued: t('bootstrap.statusQueued'),
        running: t('bootstrap.statusRunning'),
        completed: t('bootstrap.statusCompleted'),
        failed: t('bootstrap.statusFailed'),
        skipped: t('bootstrap.statusSkipped'),
    }), [t]);

    const resolvedBootstrapStatus = bootstrapStatus?.status ?? 'idle';
    const bootstrapBadgeClass = useMemo(() => {
        if (resolvedBootstrapStatus === 'running' || resolvedBootstrapStatus === 'queued') {
            return 'border-blue-500/40 bg-blue-500/10 text-blue-600';
        }
        if (resolvedBootstrapStatus === 'completed') {
            return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600';
        }
        if (resolvedBootstrapStatus === 'failed') {
            return 'border-destructive/40 bg-destructive/10 text-destructive';
        }
        if (resolvedBootstrapStatus === 'skipped') {
            return 'border-amber-500/40 bg-amber-500/10 text-amber-600';
        }
        return 'border-border/60 bg-muted/40 text-muted-foreground';
    }, [resolvedBootstrapStatus]);

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-border pb-8">
                <div className="space-y-2">
                    <h1 className="text-4xl font-bold font-display bg-gradient-to-r from-foreground to-foreground/60 bg-clip-text text-transparent">
                        {t('title')}
                    </h1>
                    <p className="text-muted-foreground text-lg max-w-2xl">
                        {t('subtitle')}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <Input
                        value={newSeriesName}
                        onChange={(e) => setNewSeriesName(e.target.value)}
                        placeholder={t('newSeriesPlaceholder')}
                        className="min-w-[220px]"
                    />
                    <Button
                        variant="cosmic"
                        onClick={handleCreateSeries}
                        isLoading={creatingSeries}
                        disabled={!newSeriesName.trim()}
                    >
                        <Plus size={16} className="mr-1" />
                        {t('newSeries')}
                    </Button>
                    <Button variant="outline" onClick={fetchSeriesList}>
                        <RefreshCw size={14} className="mr-1" />
                        {t('refresh')}
                    </Button>
                </div>
            </div>

            {seriesError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {seriesError}
                </div>
            )}

            {actionError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {actionError}
                </div>
            )}
            {actionNotice && (
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
                    {actionNotice}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
                <Card className="p-4 bg-card border-border">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Library size={16} className="text-primary" />
                            {t('seriesList')}
                        </div>
                        {seriesLoading && (
                            <RefreshCw size={14} className="animate-spin text-muted-foreground" />
                        )}
                    </div>

                    {isSeriesEmpty ? (
                        <div className="text-sm text-muted-foreground space-y-2">
                            <p>{t('empty')}</p>
                            <p className="text-xs">{t('emptyHint')}</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {seriesList.map(series => (
                                <button
                                    key={series.id}
                                    onClick={() => setSelectedSeriesId(series.id)}
                                    className={cn(
                                        "w-full text-left rounded-lg border px-3 py-2 transition-all",
                                        series.id === selectedSeriesId
                                            ? "border-primary/50 bg-primary/10 text-primary"
                                            : "border-border/60 bg-muted/40 text-foreground hover:border-primary/30"
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-medium truncate">{series.name}</span>
                                        {series.id === selectedSeriesId ? (
                                            <ChevronDown size={14} />
                                        ) : (
                                            <ChevronRight size={14} className="text-muted-foreground" />
                                        )}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {t('projectCount', { count: series.projectCount })}
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </Card>

                <div className="space-y-6">
                    <Card className="p-6 bg-card border-border">
                        {detailLoading ? (
                            <div className="flex items-center justify-center py-12">
                                <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                            </div>
                        ) : !selectedSeries ? (
                            <div className="text-sm text-muted-foreground text-center py-12">
                                {t('selectHint')}
                            </div>
                        ) : detailError ? (
                            <div className="text-sm text-destructive">{detailError}</div>
                        ) : seriesDetail ? (
                            <div className="space-y-6">
                                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                                    <div>
                                        <div className="flex items-center gap-2 text-lg font-semibold text-foreground">
                                            <Users size={18} className="text-primary" />
                                            {seriesDetail.name}
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {t('charactersCount', { count: seriesDetail.characters.length })}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={handleLoadPaletteSuggestions}
                                            isLoading={paletteSuggesting}
                                        >
                                            <Sparkles size={14} className="mr-1" />
                                            {t('palettes.suggestions')}
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setEditingCharacter(null);
                                                setCharacterModalOpen(true);
                                            }}
                                        >
                                            <Plus size={14} className="mr-1" />
                                            {t('characters.add')}
                                        </Button>
                                    </div>
                                </div>

                                <div className="rounded-lg border border-border/60 bg-muted/30 p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                            {t('bootstrap.title')}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => selectedSeriesId && fetchBootstrapStatus(selectedSeriesId)}
                                                disabled={!selectedSeriesId || bootstrapLoading}
                                            >
                                                <RefreshCw size={14} className="mr-1" />
                                                {t('bootstrap.refresh')}
                                            </Button>
                                            {bootstrapStatus?.canRetry && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={handleBootstrapRetry}
                                                    isLoading={bootstrapRetrying}
                                                    disabled={bootstrapLoading}
                                                >
                                                    <RefreshCw size={14} className="mr-1" />
                                                    {t('bootstrap.retry')}
                                                </Button>
                                            )}
                                        </div>
                                    </div>

                                    {bootstrapLoading ? (
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <RefreshCw size={12} className="animate-spin" />
                                            {t('bootstrap.loading')}
                                        </div>
                                    ) : bootstrapError ? (
                                        <div className="text-xs text-destructive">{bootstrapError}</div>
                                    ) : bootstrapStatus ? (
                                        <div className="space-y-2 text-xs text-muted-foreground">
                                            {!bootstrapStatus.enabled && (
                                                <div className="text-xs text-amber-600">{t('bootstrap.disabled')}</div>
                                            )}
                                            <div className="flex items-center gap-2">
                                                <span className="uppercase tracking-wide">{t('bootstrap.statusLabel')}</span>
                                                <span
                                                    className={cn(
                                                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide",
                                                        bootstrapBadgeClass
                                                    )}
                                                >
                                                    {bootstrapStatusLabel[resolvedBootstrapStatus] ?? t('bootstrap.statusIdle')}
                                                </span>
                                            </div>
                                            {!bootstrapStatus.job ? (
                                                <div>{t('bootstrap.summaryEmpty')}</div>
                                            ) : (
                                                <>
                                                    {bootstrapStatus.summary.query && (
                                                        <div>{t('bootstrap.queryLabel', { query: bootstrapStatus.summary.query })}</div>
                                                    )}
                                                    {bootstrapStatus.summary.sources.length > 0 && (
                                                        <div>{t('bootstrap.sourcesLabel', { sources: bootstrapStatus.summary.sources.join(', ') })}</div>
                                                    )}
                                                    <div>
                                                        {t('bootstrap.countsLabel', {
                                                            characters: bootstrapStatus.summary.characters,
                                                            references: bootstrapStatus.summary.references,
                                                            palettes: bootstrapStatus.summary.palettes,
                                                            embeddings: bootstrapStatus.summary.embeddings,
                                                            profiles: bootstrapStatus.summary.profiles,
                                                        })}
                                                    </div>
                                                    {bootstrapStatus.job?.lastError && (
                                                        <div className="text-destructive">
                                                            {t('bootstrap.lastError', { error: bootstrapStatus.job.lastError })}
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="text-xs text-muted-foreground">{t('bootstrap.summaryEmpty')}</div>
                                    )}
                                </div>

                                {seriesDetail.unassignedReferences?.length > 0 && (
                                    <div className="rounded-lg border border-border/60 bg-muted/30 p-4 space-y-2">
                                        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                            {t('references.unassigned')}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {seriesDetail.unassignedReferences.map(reference => (
                                                <div key={reference.id} className="relative group">
                                                    <img
                                                        src={reference.imageUrl}
                                                        alt={reference.label ?? 'reference'}
                                                        className="h-16 w-16 rounded-lg object-cover border border-border/60"
                                                    />
                                                    <button
                                                        onClick={() => setConfirmTarget({ type: 'reference', id: reference.id })}
                                                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-destructive text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                                                    >
                                                        <Trash2 size={12} className="mx-auto" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {seriesDetail.characters.length === 0 ? (
                                    <div className="text-sm text-muted-foreground py-12 text-center">
                                        {t('characters.empty')}
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {seriesDetail.characters.map(character => {
                                            const isExpanded = expandedCharacterId === character.id;
                                            const aliasText = character.aliases?.length
                                                ? character.aliases.join(', ')
                                                : null;
                                            const paletteStatus = getPaletteStatus(character.palettes);
                                            const paletteSuggestion = suggestionMap.get(makePaletteKey(character.id, null));
                                            const showPaletteWarning = paletteStatus !== 'ok';

                                            return (
                                                <Card key={character.id} className="p-4 border-border/70 bg-card/60">
                                                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                                                        <div className="space-y-1">
                                                            <div className="flex items-center gap-2">
                                                                <div className="text-sm font-semibold text-foreground">{character.name}</div>
                                                                {showPaletteWarning && (
                                                                    <span
                                                                        className={cn(
                                                                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide",
                                                                            paletteStatus === 'missing'
                                                                                ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
                                                                                : "border-orange-500/40 bg-orange-500/10 text-orange-600"
                                                                        )}
                                                                    >
                                                                        {paletteStatus === 'missing'
                                                                            ? t('palettes.warningMissing')
                                                                            : t('palettes.warningLow')}
                                                                        {paletteSuggestion && <Sparkles size={10} />}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {character.description && (
                                                                <div className="text-xs text-muted-foreground">{character.description}</div>
                                                            )}
                                                            {aliasText && (
                                                                <div className="text-[11px] text-muted-foreground/80">
                                                                    {t('characters.aliases', { aliases: aliasText })}
                                                                </div>
                                                            )}
                                                            {character.features && (
                                                                <div className="text-[11px] text-muted-foreground/80">
                                                                    {t('characters.features', { features: character.features })}
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    setExpandedCharacterId(isExpanded ? null : character.id)
                                                                }
                                                            >
                                                                {isExpanded ? t('characters.collapse') : t('characters.manage')}
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => {
                                                                    setEditingCharacter(character);
                                                                    setCharacterModalOpen(true);
                                                                }}
                                                            >
                                                                <Pencil size={14} />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => setConfirmTarget({
                                                                    type: 'character',
                                                                    id: character.id,
                                                                    name: character.name,
                                                                })}
                                                            >
                                                                <Trash2 size={14} />
                                                            </Button>
                                                        </div>
                                                    </div>

                                                    {isExpanded && (
                                                        <div className="mt-4 space-y-6 border-t border-border/60 pt-4">
                                                            <div className="space-y-3">
                                                                <div className="flex items-center justify-between">
                                                                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
                                                                        <PaletteIcon size={14} className="text-primary" />
                                                                        {t('palettes.title')}
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        {showPaletteWarning && (
                                                                            <Button
                                                                                variant="outline"
                                                                                size="sm"
                                                                                onClick={() => {
                                                                                    setPaletteContext({
                                                                                        characterId: character.id,
                                                                                        variantId: null,
                                                                                        palette: null,
                                                                                        suggestion: paletteSuggestion ?? null,
                                                                                    });
                                                                                    setPaletteModalOpen(true);
                                                                                }}
                                                                            >
                                                                                <Sparkles size={14} className="mr-1" />
                                                                                {t('palettes.quickFix')}
                                                                            </Button>
                                                                        )}
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            onClick={() => {
                                                                                setPaletteContext({
                                                                                    characterId: character.id,
                                                                                    variantId: null,
                                                                                    palette: null,
                                                                                    suggestion: null,
                                                                                });
                                                                                setPaletteModalOpen(true);
                                                                            }}
                                                                        >
                                                                            <Plus size={14} className="mr-1" />
                                                                            {t('palettes.add')}
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                                {character.palettes.length === 0 ? (
                                                                    <div className="text-xs text-muted-foreground">
                                                                        {t('palettes.empty')}
                                                                    </div>
                                                                ) : (
                                                                    <div className="space-y-2">
                                                                        {character.palettes.map(palette => {
                                                                            const outfit = normalizeOutfits(palette.outfits)[0];
                                                                            return (
                                                                                <div
                                                                                    key={palette.id}
                                                                                    className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 flex items-center justify-between gap-3"
                                                                                >
                                                                                    <div className="space-y-1">
                                                                                        <div className="text-xs font-semibold text-foreground">
                                                                                            {palette.label || t('palettes.defaultLabel')}
                                                                                        </div>
                                                                                        <div className="flex flex-wrap items-center gap-3">
                                                                                            <ColorSwatch color={palette.hairColor} label={tCard('hair')} />
                                                                                            <ColorSwatch color={palette.eyeColor} label={tCard('eyes')} />
                                                                                            <ColorSwatch color={palette.skinTone} label={tCard('skin')} />
                                                                                            {outfit?.primary && (
                                                                                                <ColorSwatch color={outfit.primary} label={tCard('outfit')} />
                                                                                            )}
                                                                                        </div>
                                                                                    </div>
                                                                                    <div className="flex items-center gap-2">
                                                                                        <Button
                                                                                            variant="ghost"
                                                                                            size="sm"
                                                                                        onClick={() => {
                                                                                            setPaletteContext({
                                                                                                characterId: character.id,
                                                                                                variantId: null,
                                                                                                palette,
                                                                                                suggestion: null,
                                                                                            });
                                                                                            setPaletteModalOpen(true);
                                                                                        }}
                                                                                        >
                                                                                            <Pencil size={14} />
                                                                                        </Button>
                                                                                        <Button
                                                                                            variant="ghost"
                                                                                            size="sm"
                                                                                            onClick={() => setConfirmTarget({
                                                                                                type: 'palette',
                                                                                                id: palette.id,
                                                                                            })}
                                                                                        >
                                                                                            <Trash2 size={14} />
                                                                                        </Button>
                                                                                    </div>
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </div>

                                                            <div className="space-y-3">
                                                                <div className="flex items-center justify-between">
                                                                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
                                                                        <ImageIcon size={14} className="text-primary" />
                                                                        {t('references.title')}
                                                                    </div>
                                                                    <ReferenceUploader
                                                                        label={t('references.upload')}
                                                                        onUpload={(files) => handleUploadReference(files, character.id)}
                                                                        isUploading={uploadingTarget === `character:${character.id}`}
                                                                    />
                                                                </div>
                                                                {character.references.length === 0 ? (
                                                                    <div className="text-xs text-muted-foreground">
                                                                        {t('references.empty')}
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex flex-wrap gap-2">
                                                                        {character.references.map(reference => (
                                                                            <div key={reference.id} className="relative group">
                                                                                <img
                                                                                    src={reference.imageUrl}
                                                                                    alt={reference.label ?? character.name}
                                                                                    className="h-16 w-16 rounded-lg object-cover border border-border/60"
                                                                                />
                                                                                <button
                                                                                    onClick={() => setConfirmTarget({ type: 'reference', id: reference.id })}
                                                                                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-destructive text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                                                                                >
                                                                                    <Trash2 size={12} className="mx-auto" />
                                                                                </button>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>

                                                            <div className="space-y-3">
                                                                <div className="flex items-center justify-between">
                                                                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
                                                                        <Users size={14} className="text-primary" />
                                                                        {t('variants.title')}
                                                                    </div>
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        onClick={() => {
                                                                            setVariantContext({ characterId: character.id, variant: null });
                                                                            setVariantModalOpen(true);
                                                                        }}
                                                                    >
                                                                        <Plus size={14} className="mr-1" />
                                                                        {t('variants.add')}
                                                                    </Button>
                                                                </div>
                                                                {character.variants.length === 0 ? (
                                                                    <div className="text-xs text-muted-foreground">
                                                                        {t('variants.empty')}
                                                                    </div>
                                                                ) : (
                                                                    <div className="space-y-3">
                                                                        {character.variants.map(variant => {
                                                                            const variantPaletteStatus = getPaletteStatus(variant.palettes);
                                                                            const variantSuggestion = suggestionMap.get(makePaletteKey(character.id, variant.id));
                                                                            const showVariantWarning = variantPaletteStatus !== 'ok';

                                                                            return (
                                                                                <div
                                                                                    key={variant.id}
                                                                                    className="rounded-lg border border-border/60 bg-muted/30 px-3 py-3 space-y-3"
                                                                                >
                                                                                <div className="flex items-start justify-between gap-4">
                                                                                    <div>
                                                                                        <div className="flex items-center gap-2">
                                                                                            <div className="text-sm font-semibold text-foreground">{variant.name}</div>
                                                                                            {showVariantWarning && (
                                                                                                <span
                                                                                                    className={cn(
                                                                                                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide",
                                                                                                        variantPaletteStatus === 'missing'
                                                                                                            ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
                                                                                                            : "border-orange-500/40 bg-orange-500/10 text-orange-600"
                                                                                                    )}
                                                                                                >
                                                                                                    {variantPaletteStatus === 'missing'
                                                                                                        ? t('palettes.warningMissing')
                                                                                                        : t('palettes.warningLow')}
                                                                                                    {variantSuggestion && <Sparkles size={10} />}
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                        {variant.notes && (
                                                                                            <div className="text-xs text-muted-foreground">
                                                                                                {variant.notes}
                                                                                            </div>
                                                                                        )}
                                                                                    </div>
                                                                                    <div className="flex items-center gap-2">
                                                                                        <Button
                                                                                            variant="ghost"
                                                                                            size="sm"
                                                                                            onClick={() => {
                                                                                                setVariantContext({ characterId: character.id, variant });
                                                                                                setVariantModalOpen(true);
                                                                                            }}
                                                                                        >
                                                                                            <Pencil size={14} />
                                                                                        </Button>
                                                                                        <Button
                                                                                            variant="ghost"
                                                                                            size="sm"
                                                                                            onClick={() => setConfirmTarget({
                                                                                                type: 'variant',
                                                                                                id: variant.id,
                                                                                                characterId: character.id,
                                                                                                name: variant.name,
                                                                                            })}
                                                                                        >
                                                                                            <Trash2 size={14} />
                                                                                        </Button>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="space-y-2">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                                                                            {t('palettes.variantTitle')}
                                                                                        </div>
                                                                                        <div className="flex items-center gap-2">
                                                                                            {showVariantWarning && (
                                                                                                <Button
                                                                                                    variant="outline"
                                                                                                    size="sm"
                                                                                                    onClick={() => {
                                                                                                        setPaletteContext({
                                                                                                            characterId: character.id,
                                                                                                            variantId: variant.id,
                                                                                                            palette: null,
                                                                                                            suggestion: variantSuggestion ?? null,
                                                                                                        });
                                                                                                        setPaletteModalOpen(true);
                                                                                                    }}
                                                                                                >
                                                                                                    <Sparkles size={12} className="mr-1" />
                                                                                                    {t('palettes.quickFix')}
                                                                                                </Button>
                                                                                            )}
                                                                                            <Button
                                                                                                variant="outline"
                                                                                                size="sm"
                                                                                                onClick={() => {
                                                                                                    setPaletteContext({
                                                                                                        characterId: character.id,
                                                                                                        variantId: variant.id,
                                                                                                        palette: null,
                                                                                                        suggestion: null,
                                                                                                    });
                                                                                                    setPaletteModalOpen(true);
                                                                                                }}
                                                                                            >
                                                                                                <Plus size={12} className="mr-1" />
                                                                                                {t('palettes.add')}
                                                                                            </Button>
                                                                                        </div>
                                                                                    </div>
                                                                                    {variant.palettes.length === 0 ? (
                                                                                        <div className="text-xs text-muted-foreground">
                                                                                            {t('palettes.empty')}
                                                                                        </div>
                                                                                    ) : (
                                                                                        <div className="space-y-2">
                                                                                            {variant.palettes.map(palette => {
                                                                                                const outfit = normalizeOutfits(palette.outfits)[0];
                                                                                                return (
                                                                                                    <div
                                                                                                        key={palette.id}
                                                                                                        className="rounded-lg border border-border/60 bg-card/40 px-3 py-2 flex items-center justify-between gap-3"
                                                                                                    >
                                                                                                        <div className="space-y-1">
                                                                                                            <div className="text-xs font-semibold text-foreground">
                                                                                                                {palette.label || t('palettes.defaultLabel')}
                                                                                                            </div>
                                                                                                            <div className="flex flex-wrap items-center gap-3">
                                                                                                                <ColorSwatch color={palette.hairColor} label={tCard('hair')} />
                                                                                                                <ColorSwatch color={palette.eyeColor} label={tCard('eyes')} />
                                                                                                                <ColorSwatch color={palette.skinTone} label={tCard('skin')} />
                                                                                                                {outfit?.primary && (
                                                                                                                    <ColorSwatch color={outfit.primary} label={tCard('outfit')} />
                                                                                                                )}
                                                                                                            </div>
                                                                                                        </div>
                                                                                                        <div className="flex items-center gap-2">
                                                                                                            <Button
                                                                                                                variant="ghost"
                                                                                                                size="sm"
                                                                                                            onClick={() => {
                                                                                                                setPaletteContext({
                                                                                                                    characterId: character.id,
                                                                                                                    variantId: variant.id,
                                                                                                                    palette,
                                                                                                                    suggestion: null,
                                                                                                                });
                                                                                                                setPaletteModalOpen(true);
                                                                                                            }}
                                                                                                            >
                                                                                                                <Pencil size={14} />
                                                                                                            </Button>
                                                                                                            <Button
                                                                                                                variant="ghost"
                                                                                                                size="sm"
                                                                                                                onClick={() => setConfirmTarget({
                                                                                                                    type: 'palette',
                                                                                                                    id: palette.id,
                                                                                                                })}
                                                                                                            >
                                                                                                                <Trash2 size={14} />
                                                                                                            </Button>
                                                                                                        </div>
                                                                                                    </div>
                                                                                                );
                                                                                            })}
                                                                                        </div>
                                                                                    )}
                                                                                </div>

                                                                                <div className="space-y-2">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                                                                            {t('references.variantTitle')}
                                                                                        </div>
                                                                                        <ReferenceUploader
                                                                                            label={t('references.upload')}
                                                                                            onUpload={(files) => handleUploadReference(files, character.id, variant.id)}
                                                                                            isUploading={uploadingTarget === `variant:${variant.id}`}
                                                                                        />
                                                                                    </div>
                                                                                    {variant.references.length === 0 ? (
                                                                                        <div className="text-xs text-muted-foreground">
                                                                                            {t('references.empty')}
                                                                                        </div>
                                                                                    ) : (
                                                                                        <div className="flex flex-wrap gap-2">
                                                                                            {variant.references.map(reference => (
                                                                                                <div key={reference.id} className="relative group">
                                                                                                    <img
                                                                                                        src={reference.imageUrl}
                                                                                                        alt={reference.label ?? variant.name}
                                                                                                        className="h-16 w-16 rounded-lg object-cover border border-border/60"
                                                                                                    />
                                                                                                    <button
                                                                                                        onClick={() => setConfirmTarget({ type: 'reference', id: reference.id })}
                                                                                                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-destructive text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                                                                                                    >
                                                                                                        <Trash2 size={12} className="mx-auto" />
                                                                                                    </button>
                                                                                                </div>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </Card>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : null}
                    </Card>
                </div>
            </div>

            <SeriesCharacterModal
                open={characterModalOpen}
                initial={editingCharacter}
                onClose={() => {
                    setCharacterModalOpen(false);
                    setEditingCharacter(null);
                }}
                onSave={handleSaveCharacter}
                isSaving={characterSaving}
            />

            <VariantModal
                open={variantModalOpen}
                initial={variantContext?.variant ?? null}
                onClose={() => {
                    setVariantModalOpen(false);
                    setVariantContext(null);
                }}
                onSave={handleSaveVariant}
                isSaving={variantSaving}
            />

            <PaletteModal
                open={paletteModalOpen}
                initial={paletteContext?.palette ?? null}
                prefill={palettePrefill}
                onClose={() => {
                    setPaletteModalOpen(false);
                    setPaletteContext(null);
                }}
                onSave={handleSavePalette}
                isSaving={paletteSaving}
            />

            <ConfirmModal
                isOpen={Boolean(confirmTarget)}
                onClose={() => setConfirmTarget(null)}
                onConfirm={handleDelete}
                title={t('delete.title')}
                message={t('delete.message', { name: confirmTarget?.name || '' })}
                confirmText={t('delete.confirm')}
                cancelText={t('actions.cancel')}
                isLoading={deleteLoading}
            />
        </div>
    );
}
