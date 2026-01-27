"use client";

import type { Dispatch, SetStateAction } from 'react';
import { Button, Card, Input } from '@/components/ui';
import { COLOR_STYLES, RESOLUTIONS, SUPPORTED_LANGUAGES } from '@/config';
import { AlertCircle, ArrowLeft, ArrowRight, Clock, Crown, Globe, Maximize2, Palette, Sparkles, Wand2, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ProjectSettings, SeriesOption } from './types';
import { useTranslations } from 'next-intl';

interface ProjectSettingsStepProps {
    projectName: string;
    onProjectNameChange: (value: string) => void;
    settings: ProjectSettings;
    setSettings: Dispatch<SetStateAction<ProjectSettings>>;
    seriesOptions: SeriesOption[];
    isSeriesLoading: boolean;
    selectedPagesCount: number;
    estimatedCredits: number;
    estimatedMinutes: number;
    userPlan: string;
    isProPlus: boolean;
    onBack: () => void;
    onContinue: () => void;
}

export function ProjectSettingsStep({
    projectName,
    onProjectNameChange,
    settings,
    setSettings,
    seriesOptions,
    isSeriesLoading,
    selectedPagesCount,
    estimatedCredits,
    estimatedMinutes,
    userPlan,
    isProPlus,
    onBack,
    onContinue,
}: ProjectSettingsStepProps) {
    const t = useTranslations('projects.new.settings');

    type PresetDefinition = {
        key: 'fast' | 'hq' | 'clean';
        title: string;
        description: string;
        icon: typeof Zap;
        settings: Partial<ProjectSettings>;
        badge?: string;
    };

    const presets: PresetDefinition[] = [
        {
            key: 'fast',
            title: t('presets.fast.title'),
            description: t('presets.fast.desc'),
            icon: Zap,
            settings: {
                colorize: true,
                translate: false,
                colorStyle: 'ANIME',
                resolution: 'HD',
                aiModel: 'FLASH',
            },
        },
        {
            key: 'hq',
            title: t('presets.hq.title'),
            description: t('presets.hq.desc'),
            icon: Sparkles,
            settings: {
                colorize: true,
                translate: false,
                colorStyle: 'REALISTIC',
                resolution: 'FOUR_K',
                aiModel: 'PRO',
            },
            badge: 'PRO+',
        },
        {
            key: 'clean',
            title: t('presets.clean.title'),
            description: t('presets.clean.desc'),
            icon: Wand2,
            settings: {
                colorize: false,
                translate: true,
                resolution: 'HD',
                aiModel: 'PRO',
            },
            badge: 'PRO',
        },
    ];

    const isPresetActive = (presetSettings: Partial<ProjectSettings>) =>
        Object.entries(presetSettings).every(([key, value]) =>
            settings[key as keyof ProjectSettings] === value
        );

    const isPresetAvailable = (presetSettings: Partial<ProjectSettings>) => {
        if (!presetSettings.resolution || !presetSettings.aiModel) return true;
        const resolution = RESOLUTIONS.find(
            (res) => res.value === presetSettings.resolution && res.model.toUpperCase() === presetSettings.aiModel
        );
        return resolution ? resolution.available.includes(userPlan) : true;
    };

    const applyPreset = (presetSettings: Partial<ProjectSettings>) => {
        setSettings((prev) => ({
            ...prev,
            ...presetSettings,
        }));
    };

    const formatEstimateTime = (minutes: number) => {
        if (minutes <= 0) return t('estimate.none');
        if (minutes < 60) return t('estimate.minutes', { count: minutes });
        const hours = Math.floor(minutes / 60);
        const remainder = minutes % 60;
        if (remainder === 0) return t('estimate.hours', { count: hours });
        return t('estimate.hoursMinutes', { hours, minutes: remainder });
    };

    const isCustomLangMissing = settings.translate && settings.useCustomLang && !settings.customLang.trim();
    const hasSeriesSelection = Boolean(settings.seriesId || settings.seriesName.trim());
    const seriesSelectValue = settings.seriesId ?? 'new';
    const isSeriesMissing = !hasSeriesSelection;

    const handleSeriesSelect = (value: string) => {
        if (value === 'new') {
            setSettings(prev => ({
                ...prev,
                seriesId: null,
                seriesName: prev.seriesId ? projectName : (prev.seriesName || projectName),
            }));
            return;
        }

        const selected = seriesOptions.find(option => option.id === value);
        setSettings(prev => ({
            ...prev,
            seriesId: value,
            seriesName: selected?.name || prev.seriesName,
            importCharacters: true,
        }));
    };

    return (
        <Card variant="glass" className="p-8 space-y-8 animate-in fade-in slide-in-from-right-8 duration-500 bg-card/60 border-border">
            <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-secondary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-secondary/20">
                    <Wand2 size={32} className="text-secondary" />
                </div>
                <h1 className="text-3xl font-display font-bold text-foreground">{t('title')}</h1>
                <p className="text-muted-foreground">{t('subtitle')}</p>
            </div>

            <div className="space-y-8">
                <div className="space-y-4">
                    <Input
                        label={t('projectName')}
                        placeholder={t('projectPlaceholder')}
                        value={projectName}
                        onChange={(e) => onProjectNameChange(e.target.value)}
                        className="text-lg bg-input border-border text-foreground"
                    />
                </div>

                <div className="space-y-3">
                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                        <Palette size={14} /> {t('series.title')}
                    </label>
                    <div className="space-y-3">
                        <select
                            value={seriesSelectValue}
                            onChange={(e) => handleSeriesSelect(e.target.value)}
                            className="bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                            disabled={isSeriesLoading}
                        >
                            <option value="new">{t('series.create')}</option>
                            {seriesOptions.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.name}
                                </option>
                            ))}
                        </select>
                        {seriesSelectValue === 'new' && (
                            <Input
                                label={t('series.name')}
                                placeholder={t('series.placeholder')}
                                value={settings.seriesName}
                                onChange={(e) => setSettings(prev => ({ ...prev, seriesName: e.target.value }))}
                                className="bg-input border-border text-foreground"
                            />
                        )}
                        {seriesSelectValue !== 'new' && (
                            <label className="flex items-start gap-3 text-xs text-muted-foreground">
                                <input
                                    type="checkbox"
                                    checked={settings.importCharacters}
                                    onChange={(e) => setSettings(prev => ({ ...prev, importCharacters: e.target.checked }))}
                                    className="mt-0.5 h-4 w-4 rounded border-border bg-input text-primary focus:ring-primary"
                                />
                                <span>
                                    <span className="font-medium text-foreground">{t('series.importLabel')}</span>
                                    <span className="block text-[11px] text-muted-foreground">
                                        {t('series.importHint')}
                                    </span>
                                </span>
                            </label>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">{t('series.help')}</p>
                </div>

                {/* Presets */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                        <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                            <Sparkles size={14} /> {t('presets.title')}
                        </label>
                        <span className="text-xs text-muted-foreground">{t('presets.subtitle')}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {presets.map((preset) => {
                            const isActive = isPresetActive(preset.settings);
                            const isAvailable = isPresetAvailable(preset.settings);
                            const Icon = preset.icon;

                            return (
                                <button
                                    key={preset.key}
                                    className={cn(
                                        "relative flex flex-col gap-3 p-4 rounded-xl border text-left transition-all",
                                        isActive
                                            ? "bg-gradient-to-br from-primary/20 to-purple-900/40 border-primary ring-2 ring-primary/20"
                                            : "bg-muted/50 border-border hover:border-border/80",
                                        !isAvailable && "opacity-60 cursor-not-allowed grayscale"
                                    )}
                                    onClick={() => isAvailable && applyPreset(preset.settings)}
                                    disabled={!isAvailable}
                                >
                                    <div className="flex items-start gap-3">
                                        <div className={cn(
                                            "h-10 w-10 rounded-lg flex items-center justify-center",
                                            isActive ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                                        )}>
                                            <Icon size={20} />
                                        </div>
                                        <div className="flex-1 space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className={cn("text-sm font-semibold", isActive ? "text-primary" : "text-foreground")}>
                                                    {preset.title}
                                                </span>
                                                {preset.badge && (
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400">
                                                        {preset.badge}
                                                    </span>
                                                )}
                                                {isActive && (
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                                                        {t('presets.active')}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">{preset.description}</p>
                                        </div>
                                    </div>

                                    {!isAvailable && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-xl">
                                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                                <Crown size={12} className="text-amber-500" />
                                                {t('presets.upgrade')}
                                            </span>
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Operations */}
                <div className="space-y-4">
                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                        <Zap size={14} /> {t('operations')}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button
                            className={cn(
                                "flex items-start gap-4 p-4 rounded-xl border transition-all text-left",
                                settings.colorize
                                    ? "bg-primary/10 border-primary shadow-[0_0_10px_rgba(124,58,237,0.2)]"
                                    : "bg-muted/50 border-border hover:border-border/80"
                            )}
                            onClick={() => setSettings({ ...settings, colorize: !settings.colorize })}
                        >
                            <div className={cn("p-2 rounded-lg", settings.colorize ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
                                <Palette size={20} />
                            </div>
                            <div>
                                <h3 className={cn("font-bold", settings.colorize ? "text-primary" : "text-foreground")}>{t('colorize.title')}</h3>
                                <p className="text-xs text-muted-foreground mt-1">{t('colorize.desc')}</p>
                            </div>
                        </button>

                        <button
                            className={cn(
                                "flex items-start gap-4 p-4 rounded-xl border transition-all text-left",
                                settings.translate
                                    ? "bg-secondary/10 border-secondary shadow-[0_0_10px_rgba(34,211,238,0.2)]"
                                    : "bg-muted/50 border-border hover:border-border/80"
                            )}
                            onClick={() => setSettings({ ...settings, translate: !settings.translate })}
                        >
                            <div className={cn("p-2 rounded-lg", settings.translate ? "bg-secondary text-black" : "bg-muted text-muted-foreground")}>
                                <Globe size={20} />
                            </div>
                            <div>
                                <h3 className={cn("font-bold", settings.translate ? "text-secondary" : "text-foreground")}>{t('translate.title')}</h3>
                                <p className="text-xs text-muted-foreground mt-1">{t('translate.desc')}</p>
                            </div>
                        </button>
                    </div>
                </div>

                {/* Color Styles */}
                {settings.colorize && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                        <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                            <Sparkles size={14} /> {t('colorStyle')}
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                            {COLOR_STYLES.map((style) => {
                                const isSelected = settings.colorStyle === style.value;
                                const isCustom = style.value === 'CUSTOM';
                                const isLocked = isCustom && !isProPlus;
                                const styleKey = style.value;

                                return (
                                    <button
                                        key={style.value}
                                        className={cn(
                                            "relative flex flex-col items-center justify-center p-3 rounded-xl border transition-all gap-2 h-28 group",
                                            isSelected
                                                ? "bg-gradient-to-br from-primary/20 to-purple-900/40 border-primary ring-2 ring-primary/20"
                                                : "bg-muted/50 border-border hover:border-border/80",
                                            isLocked && "opacity-50 cursor-not-allowed grayscale"
                                        )}
                                        onClick={() => !isLocked && setSettings({ ...settings, colorStyle: style.value })}
                                        disabled={isLocked}
                                        title={t(`styles.${styleKey}.desc`)}
                                    >
                                        <span className="text-2xl group-hover:scale-110 transition-transform duration-300">{style.icon}</span>
                                        <span className={cn("text-xs font-medium text-center", isSelected ? "text-primary" : "text-muted-foreground")}>
                                            {t(`styles.${styleKey}.label`)}
                                        </span>
                                        {isLocked && (
                                            <div className="absolute top-2 right-2 text-yellow-500">🔒</div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {settings.colorStyle === 'CUSTOM' && isProPlus && (
                            <div className="space-y-2">
                                <label className="text-xs font-medium text-yellow-500 flex items-center gap-1">
                                    <Crown size={12} /> {t('customPrompt')}
                                </label>
                                <textarea
                                    className="w-full bg-input border border-yellow-500/30 rounded-lg p-3 text-sm focus:outline-none focus:border-yellow-500/50 placeholder:text-muted-foreground resize-none h-24 text-foreground"
                                    placeholder={t('customPromptPlaceholder')}
                                    value={settings.customStylePrompt}
                                    onChange={(e) => setSettings({ ...settings, customStylePrompt: e.target.value })}
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* Languages */}
                {settings.translate && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                        <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                            <Globe size={14} /> {t('targetLang')}
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {SUPPORTED_LANGUAGES.map((lang) => (
                                <button
                                    key={lang.code}
                                    className={cn(
                                        "flex items-center gap-3 p-3 rounded-lg border text-left transition-all",
                                        !settings.useCustomLang && settings.targetLang === lang.code
                                            ? "bg-secondary/10 border-secondary ring-1 ring-secondary/20"
                                            : "bg-muted/50 border-border hover:bg-muted"
                                    )}
                                    onClick={() => setSettings({ ...settings, targetLang: lang.code, useCustomLang: false })}
                                >
                                    <span className="text-xl">{lang.flag}</span>
                                    <span className={cn("text-sm font-medium", !settings.useCustomLang && settings.targetLang === lang.code ? "text-secondary" : "text-foreground")}>
                                        {t(`languages.${lang.code}`)}
                                    </span>
                                </button>
                            ))}
                        </div>

                        {/* Custom Language for Pro+ */}
                        {isProPlus && (
                            <div className="mt-4 p-4 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
                                <label className="text-xs font-medium text-yellow-500 flex items-center gap-1 mb-2">
                                    <Crown size={12} /> {t('customLangTitle')}
                                </label>
                                <div className="flex gap-3">
                                    <button
                                        className={cn(
                                            "px-4 py-2 rounded-lg border text-sm font-medium transition-all",
                                            settings.useCustomLang
                                                ? "bg-yellow-500/20 border-yellow-500 text-yellow-400"
                                                : "bg-muted/50 border-border text-muted-foreground hover:bg-muted"
                                        )}
                                        onClick={() => setSettings({ ...settings, useCustomLang: !settings.useCustomLang })}
                                    >
                                        {settings.useCustomLang ? t('usingCustom') : t('useCustomLang')}
                                    </button>
                                    {settings.useCustomLang && (
                                        <Input
                                            placeholder={t('customLangPlaceholder')}
                                            value={settings.customLang}
                                            onChange={(e) => setSettings({ ...settings, customLang: e.target.value })}
                                            className="flex-1 bg-input border-yellow-500/30 text-foreground"
                                        />
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Resolution Selection */}
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                        <Maximize2 size={14} /> {t('outputResolution')}
                    </label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {RESOLUTIONS.map((res) => {
                            const isAvailable = res.available.includes(userPlan);
                            const resKey = res.model === 'pro' && res.value === 'HD' ? 'HD_PRO' : res.value;
                            const isActuallySelected = res.value === settings.resolution && res.model.toUpperCase() === settings.aiModel;

                            return (
                                <button
                                    key={`${res.value}_${res.model}`}
                                    className={cn(
                                        "relative flex flex-col items-center justify-center p-4 rounded-xl border transition-all gap-1",
                                        isActuallySelected
                                            ? "bg-gradient-to-br from-primary/20 to-purple-900/40 border-primary ring-2 ring-primary/20"
                                            : "bg-muted/50 border-border hover:border-border/80",
                                        !isAvailable && "opacity-50 cursor-not-allowed grayscale"
                                    )}
                                    onClick={() => isAvailable && setSettings({
                                        ...settings,
                                        resolution: res.value,
                                        aiModel: res.model.toUpperCase() as 'FLASH' | 'PRO'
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
                                        "text-base font-bold",
                                        isActuallySelected ? "text-primary" : "text-foreground"
                                    )}>
                                        {t(`resolutions.${resKey}.label`)}
                                    </span>

                                    <span className={cn(
                                        "text-xs font-semibold px-2 py-0.5 rounded-full mt-1",
                                        res.premium
                                            ? "bg-amber-500/20 text-amber-400"
                                            : "bg-green-500/20 text-green-400"
                                    )}>
                                        {t('creditsPerPage', { count: res.credits, s: res.credits > 1 ? 's' : '' })}
                                    </span>

                                    <span className="text-[10px] text-muted-foreground mt-1">
                                        {t(`resolutions.${resKey}.desc`)}
                                    </span>

                                    {!isAvailable && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-xl">
                                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                                <Crown size={12} className="text-amber-500" />
                                                {t('upgradeRequired')}
                                            </span>
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {settings.aiModel === 'PRO' && (
                        <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                            <AlertCircle size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
                            <div className="text-sm">
                                <p className="font-medium text-amber-400">{t('proModelTitle')}</p>
                                <p className="text-muted-foreground text-xs mt-1">
                                    {t('proModelDesc')}
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Estimate */}
                <div className="rounded-xl border border-border/60 bg-muted/40 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                        <Clock size={14} /> {t('estimate.title')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <p className="text-xs text-muted-foreground">{t('estimate.creditsLabel')}</p>
                            <p className="text-lg font-semibold text-foreground">{estimatedCredits}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-xs text-muted-foreground">{t('estimate.timeLabel')}</p>
                            <p className="text-lg font-semibold text-foreground">{formatEstimateTime(estimatedMinutes)}</p>
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground">{t('estimate.caption', { count: selectedPagesCount })}</p>
                </div>
            </div>

            <div className="flex justify-between pt-6 border-t border-border/50">
                <Button variant="ghost" onClick={onBack} icon={ArrowLeft}>{t('cancel')}</Button>
                <Button
                    variant="cosmic"
                    onClick={onContinue}
                    icon={ArrowRight}
                    disabled={!projectName || (!settings.colorize && !settings.translate) || isCustomLangMissing || isSeriesMissing}
                >
                    {t('next')}
                </Button>
            </div>
        </Card>
    );
}
