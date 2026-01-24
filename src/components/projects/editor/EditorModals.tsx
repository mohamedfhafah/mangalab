"use client";

import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { RESOLUTIONS } from '@/config';
import { Check, Crown, Languages, Palette, SlidersHorizontal, Sparkles, Wand2, X, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

interface MagicFixModalProps {
    open: boolean;
    prompt: string;
    onPromptChange: (value: string) => void;
    onClose: () => void;
    onApply: () => void;
}

export function MagicFixModal({
    open,
    prompt,
    onPromptChange,
    onClose,
    onApply,
}: MagicFixModalProps) {
    const t = useTranslations('projects.editor.modals.magic');
    const tGlobal = useTranslations('projects.new.upload'); // for Cancel

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <Card className="w-full max-w-lg p-6 space-y-6 bg-card border-border">
                <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-500/20 rounded-lg text-purple-400"><Sparkles size={24} /></div>
                        <div>
                            <h3 className="text-xl font-bold">{t('title')}</h3>
                            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-muted-foreground hover:text-white"><X size={20} /></button>
                </div>
                <textarea
                    value={prompt}
                    onChange={(e) => onPromptChange(e.target.value)}
                    className="w-full h-32 bg-muted/50 border border-border rounded-xl p-4 resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 placeholder:text-muted-foreground"
                    placeholder={t('placeholder')}
                />
                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button variant="ghost" onClick={onClose}>{tGlobal('cancel')}</Button>
                    <Button variant="cosmic" onClick={onApply} icon={Wand2}>{t('apply')}</Button>
                </div>
            </Card>
        </div>
    );
}

interface StyleModalProps {
    open: boolean;
    tempStyle: string;
    onSelectStyle: (style: string) => void;
    onClose: () => void;
    onApply: () => void;
}

export function StyleModal({
    open,
    tempStyle,
    onSelectStyle,
    onClose,
    onApply,
}: StyleModalProps) {
    const t = useTranslations('projects.editor.modals.style');
    const tGlobal = useTranslations('projects.new.upload'); // for Cancel

    if (!open) return null;

    const STYLE_OPTIONS = [
        { id: 'ANIME', label: t('options.ANIME'), color: 'bg-pink-500' },
        { id: 'REALISTIC', label: t('options.REALISTIC'), color: 'bg-blue-500' },
        { id: 'SOFT', label: t('options.SOFT'), color: 'bg-green-500' },
        { id: 'BW', label: t('options.BW'), color: 'bg-zinc-500' },
    ];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <Card className="w-full max-w-lg p-6 space-y-6 bg-card border-border">
                <div className="flex justify-between items-center">
                    <h3 className="text-xl font-bold flex items-center gap-2"><Palette className="text-secondary" /> {t('title')}</h3>
                    <button onClick={onClose}><X size={20} /></button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    {STYLE_OPTIONS.map((style) => (
                        <button
                            key={style.id}
                            className={cn(
                                "p-4 rounded-xl border text-left transition-all",
                                tempStyle === style.id ? "bg-primary/10 border-primary text-primary" : "bg-muted/50 border-border text-muted-foreground hover:border-foreground/30"
                            )}
                            onClick={() => onSelectStyle(style.id)}
                        >
                            <div className={`w-8 h-8 rounded-full mb-3 ${style.color} opacity-80`} />
                            <div className="font-bold">{style.label}</div>
                        </button>
                    ))}
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button variant="ghost" onClick={onClose}>{tGlobal('cancel')}</Button>
                    <Button variant="primary" onClick={onApply}>{t('apply')}</Button>
                </div>
            </Card>
        </div>
    );
}

interface PageSettingsModalProps {
    open: boolean;
    settings: { style: string; resolution: string; aiModel: 'FLASH' | 'PRO' };
    userPlan: string;
    isProPlus: boolean;
    onChange: (next: { style: string; resolution: string; aiModel: 'FLASH' | 'PRO' }) => void;
    onClose: () => void;
    onApply: () => void;
}

export function PageSettingsModal({
    open,
    settings,
    userPlan,
    isProPlus,
    onChange,
    onClose,
    onApply,
}: PageSettingsModalProps) {
    const t = useTranslations('projects.editor.modals.settings');
    const tSettings = useTranslations('projects.new.settings');
    const tGlobal = useTranslations('projects.new.upload');

    if (!open) return null;

    const STYLE_OPTIONS = [
        { id: 'ANIME', label: tSettings('styles.ANIME.label') },
        { id: 'REALISTIC', label: tSettings('styles.REALISTIC.label') },
        { id: 'SOFT', label: tSettings('styles.SOFT.label') },
    ];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <Card className="w-full max-w-2xl p-6 space-y-6 bg-card border-border">
                <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-amber-500/20 rounded-lg text-amber-400"><SlidersHorizontal size={22} /></div>
                        <div>
                            <h3 className="text-xl font-bold">{t('title')}</h3>
                            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-muted-foreground hover:text-white"><X size={20} /></button>
                </div>

                <div className="space-y-4">
                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{t('style')}</label>
                    <div className="grid grid-cols-3 gap-3">
                        {STYLE_OPTIONS.map(style => (
                            <button
                                key={style.id}
                                className={cn(
                                    "rounded-xl border px-3 py-3 text-sm font-medium transition-all",
                                    settings.style === style.id
                                        ? "bg-primary/10 border-primary text-primary"
                                        : "bg-muted/50 border-border text-muted-foreground hover:border-border/80"
                                )}
                                onClick={() => onChange({ ...settings, style: style.id })}
                            >
                                {style.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-4">
                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{t('resolution')}</label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {RESOLUTIONS.map((res) => {
                            const isAvailable = res.available.includes(userPlan);
                            const resKey = res.model === 'pro' && res.value === 'HD' ? 'HD_PRO' : res.value;
                            const isSelected = res.value === settings.resolution && res.model.toUpperCase() === settings.aiModel;

                            return (
                                <button
                                    key={`${res.value}_${res.model}`}
                                    className={cn(
                                        "relative flex flex-col items-center justify-center p-3 rounded-xl border transition-all gap-1",
                                        isSelected
                                            ? "bg-gradient-to-br from-primary/20 to-purple-900/40 border-primary ring-2 ring-primary/20"
                                            : "bg-muted/50 border-border hover:border-border/80",
                                        !isAvailable && "opacity-50 cursor-not-allowed grayscale"
                                    )}
                                    onClick={() => isAvailable && onChange({
                                        ...settings,
                                        resolution: res.value,
                                        aiModel: res.model.toUpperCase() as 'FLASH' | 'PRO',
                                    })}
                                    disabled={!isAvailable}
                                >
                                    {res.premium && (
                                        <div className="absolute top-2 right-2 flex items-center gap-1 text-amber-500">
                                            <Crown size={12} />
                                            <span className="text-[10px] font-bold">PRO</span>
                                        </div>
                                    )}

                                    <span className={cn(
                                        "text-sm font-bold text-center",
                                        isSelected ? "text-primary" : "text-foreground"
                                    )}>
                                        {tSettings(`resolutions.${resKey}.label`)}
                                    </span>

                                    <span className={cn(
                                        "text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1",
                                        res.premium
                                            ? "bg-amber-500/20 text-amber-400"
                                            : "bg-green-500/20 text-green-400"
                                    )}>
                                        {tSettings('creditsPerPage', { count: res.credits, s: res.credits > 1 ? 's' : '' })}
                                    </span>

                                    {!isAvailable && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-xl">
                                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                                <Crown size={12} className="text-amber-500" />
                                                {tSettings('upgradeRequired')}
                                            </span>
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {settings.aiModel === 'PRO' && (
                        <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                            <Crown size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
                            <div className="text-sm">
                                <p className="font-medium text-amber-400">{tSettings('proModelTitle')}</p>
                                <p className="text-muted-foreground text-xs mt-1">
                                    {tSettings('proModelDesc')}
                                </p>
                            </div>
                        </div>
                    )}

                    {settings.style === 'CUSTOM' && !isProPlus && (
                        <div className="text-xs text-muted-foreground">{t('customStyleNote')}</div>
                    )}
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button variant="ghost" onClick={onClose}>{tGlobal('cancel')}</Button>
                    <Button variant="primary" onClick={onApply}>{t('apply')}</Button>
                </div>
            </Card>
        </div>
    );
}

interface CharacterColorsModalProps {
    open: boolean;
    projectId: string;
    isProcessing: boolean;
    onClose: () => void;
    onApplyAll: () => void;
}

type CharacterPalette = {
    id: string;
    name: string;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
};

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
    return (
        <label className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
            <span className="w-14">{label}</span>
            <input
                type="color"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="h-7 w-7 rounded border border-border bg-transparent"
            />
            <input
                type="text"
                value={value.toUpperCase()}
                onChange={(event) => onChange(event.target.value)}
                className="flex-1 rounded-md border border-border bg-input px-2 py-1 text-[11px] font-mono uppercase text-foreground"
            />
        </label>
    );
}

export function CharacterColorsModal({
    open,
    projectId,
    isProcessing,
    onClose,
    onApplyAll,
}: CharacterColorsModalProps) {
    const t = useTranslations('projects.editor.modals.colors');
    const tGlobal = useTranslations('projects.new.upload');
    const [characters, setCharacters] = useState<CharacterPalette[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        let cancelled = false;

        const fetchCharacters = async () => {
            setIsLoading(true);
            setError('');
            try {
                const response = await fetch(`/api/projects/${projectId}/characters`);
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || t('loadFailed'));
                if (!cancelled) {
                    setCharacters(data.profiles || []);
                    setDirtyIds(new Set());
                }
            } catch (err) {
                if (!cancelled) setError(err instanceof Error ? err.message : t('loadFailed'));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchCharacters();

        return () => {
            cancelled = true;
        };
    }, [open, projectId, t]);

    const updateColor = (id: string, key: keyof Pick<CharacterPalette, 'hairColor' | 'eyeColor' | 'skinTone'>, value: string) => {
        setCharacters(prev => prev.map(char => char.id === id ? { ...char, [key]: value } : char));
        setDirtyIds(prev => {
            const next = new Set(prev);
            next.add(id);
            return next;
        });
    };

    const handleSave = async (character: CharacterPalette) => {
        setSavingId(character.id);
        setError('');
        try {
            const response = await fetch(`/api/projects/${projectId}/characters/${character.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    hairColor: character.hairColor,
                    eyeColor: character.eyeColor,
                    skinTone: character.skinTone,
                }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || t('saveFailed'));

            setCharacters(prev => prev.map(char => char.id === character.id ? data.profile : char));
            setDirtyIds(prev => {
                const next = new Set(prev);
                next.delete(character.id);
                return next;
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : t('saveFailed'));
        } finally {
            setSavingId(null);
        }
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <Card className="w-full max-w-3xl p-6 space-y-5 bg-card border-border">
                <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-emerald-500/20 rounded-lg text-emerald-400"><Palette size={22} /></div>
                        <div>
                            <h3 className="text-xl font-bold">{t('title')}</h3>
                            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-muted-foreground hover:text-white"><X size={20} /></button>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-4 py-3">
                    <div>
                        <p className="text-sm font-medium text-foreground">{t('applyTitle')}</p>
                        <p className="text-xs text-muted-foreground">{t('applyHint')}</p>
                    </div>
                    <Button variant="cosmic" size="sm" onClick={onApplyAll} disabled={isProcessing || isLoading}>
                        {t('applyAll')}
                    </Button>
                </div>

                {error && (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        {error}
                    </div>
                )}

                {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                ) : characters.length === 0 ? (
                    <div className="rounded-lg border border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                        {t('empty')}
                    </div>
                ) : (
                    <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                        {characters.map(character => {
                            const isDirty = dirtyIds.has(character.id);
                            const isSaving = savingId === character.id;
                            return (
                                <div key={character.id} className="rounded-xl border border-border/60 bg-card/60 p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-sm font-semibold text-foreground">{character.name}</p>
                                            <p className="text-[11px] text-muted-foreground">{t('paletteHint')}</p>
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleSave(character)}
                                            disabled={!isDirty || isSaving}
                                        >
                                            {isSaving ? t('saving') : t('save')}
                                        </Button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <ColorField label={t('hair')} value={character.hairColor} onChange={(value) => updateColor(character.id, 'hairColor', value)} />
                                        <ColorField label={t('eyes')} value={character.eyeColor} onChange={(value) => updateColor(character.id, 'eyeColor', value)} />
                                        <ColorField label={t('skin')} value={character.skinTone} onChange={(value) => updateColor(character.id, 'skinTone', value)} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button variant="ghost" onClick={onClose}>{tGlobal('cancel')}</Button>
                </div>
            </Card>
        </div>
    );
}

interface TranslateModalProps {
    open: boolean;
    targetLang: string;
    onTargetLangChange: (value: string) => void;
    onClose: () => void;
    onTranslate: () => void;
}

export function TranslateModal({
    open,
    targetLang,
    onTargetLangChange,
    onClose,
    onTranslate,
}: TranslateModalProps) {
    const t = useTranslations('projects.editor.modals.translate');
    const tSettings = useTranslations('projects.new.settings');

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <Card className="w-full max-w-sm p-6 space-y-6 bg-card border-border">
                <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold flex items-center gap-2"><Languages className="text-cyan-400" /> {t('title')}</h3>
                    <button onClick={onClose}><X size={20} /></button>
                </div>
                <div className="space-y-4">
                    <label className="text-sm text-muted-foreground uppercase font-bold tracking-wider">{t('target')}</label>
                    <select
                        value={targetLang}
                        onChange={(e) => onTargetLangChange(e.target.value)}
                        className="w-full bg-input border border-border rounded-lg p-3 text-foreground focus:outline-none focus:border-primary"
                    >
                        {['en', 'fr', 'es', 'ja', 'ko', 'zh', 'de', 'it'].map(lang => (
                            <option key={lang} value={lang}>{tSettings(`languages.${lang}`)}</option>
                        ))}
                    </select>
                </div>
                <Button className="w-full" variant="secondary" onClick={onTranslate}>
                    {t('apply')}
                </Button>
            </Card>
        </div>
    );
}

interface UpgradeModalProps {
    open: boolean;
    onClose: () => void;
    onUpgrade: () => void;
}

export function UpgradeModal({ open, onClose, onUpgrade }: UpgradeModalProps) {
    const t = useTranslations('projects.editor.modals.upgrade');

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in zoom-in-95 duration-200">
            <Card variant="neon" className="w-full max-w-md p-8 text-center space-y-6 relative overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-yellow-400 via-orange-500 to-red-500" />
                <div className="w-20 h-20 bg-gradient-to-br from-yellow-400 to-orange-600 rounded-full flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(234,179,8,0.4)]">
                    <Crown size={40} className="text-white" />
                </div>
                <div>
                    <h2 className="text-3xl font-display font-bold text-white mb-2">{t('title')}</h2>
                    <p className="text-yellow-200/80">{t('subtitle')}</p>
                </div>
                <ul className="text-left space-y-3 bg-white/5 p-6 rounded-2xl border border-white/10">
                    {['0', '1', '2', '3'].map((key) => (
                        <li key={key} className="flex items-center gap-3 text-sm">
                            <div className="p-1 bg-green-500/20 rounded-full text-green-400"><Check size={12} strokeWidth={3} /></div>
                            <span>{t(`features.${key}`)}</span>
                        </li>
                    ))}
                </ul>
                <div className="grid grid-cols-2 gap-3">
                    <Button variant="ghost" onClick={onClose}>{t('later')}</Button>
                    <Button variant="cosmic" onClick={onUpgrade} icon={Zap}>{t('cta')}</Button>
                </div>
            </Card>
        </div>
    );
}
