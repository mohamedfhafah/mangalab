'use client';

import React, { useState } from 'react';
import { Button, Input } from '@/components/ui';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Outfit {
    name: string;
    primary: string;
    secondary?: string;
}

export interface CharacterFormData {
    name: string;
    description?: string;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Outfit[];
    features?: string;
}

interface CharacterFormProps {
    initialData?: Partial<CharacterFormData>;
    onSubmit: (data: CharacterFormData) => void;
    onCancel: () => void;
    isLoading?: boolean;
    title?: string;
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return (
        <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">{label}</label>
            <div className="flex items-center gap-2">
                <input
                    type="color"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-10 h-10 rounded-lg border border-border cursor-pointer bg-transparent"
                />
                <input
                    type="text"
                    value={value.toUpperCase()}
                    onChange={(e) => onChange(e.target.value)}
                    className="flex-1 px-3 py-2 bg-input border border-border rounded-lg text-sm font-mono uppercase"
                    placeholder="#000000"
                    maxLength={7}
                />
            </div>
        </div>
    );
}

export function CharacterForm({ initialData, onSubmit, onCancel, isLoading, title }: CharacterFormProps) {
    const t = useTranslations('characters.form');

    const [formData, setFormData] = useState<CharacterFormData>({
        name: '',
        description: '',
        hairColor: '#000000',
        eyeColor: '#000000',
        skinTone: '#FDE68A',
        outfits: [{ name: 'Default', primary: '#808080' }],
        features: '',
        ...initialData,
    });

    const [errors, setErrors] = useState<Record<string, string>>({});

    const validate = (): boolean => {
        const newErrors: Record<string, string> = {};

        if (!formData.name.trim()) {
            newErrors.name = t('errors.nameRequired');
        }

        const hexRegex = /^#[0-9A-Fa-f]{6}$/;
        if (!hexRegex.test(formData.hairColor)) {
            newErrors.hairColor = t('errors.invalidHex');
        }
        if (!hexRegex.test(formData.eyeColor)) {
            newErrors.eyeColor = t('errors.invalidHex');
        }
        if (!hexRegex.test(formData.skinTone)) {
            newErrors.skinTone = t('errors.invalidHex');
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (validate()) {
            onSubmit(formData);
        }
    };

    const updateOutfit = (index: number, field: keyof Outfit, value: string) => {
        const newOutfits = [...formData.outfits];
        newOutfits[index] = { ...newOutfits[index], [field]: value };
        setFormData({ ...formData, outfits: newOutfits });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border">
                    <h2 className="text-lg font-semibold text-foreground">
                        {title || (initialData?.name ? t('titleUpdate') : t('titleAdd'))}
                    </h2>
                    <button
                        onClick={onCancel}
                        className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
                    {/* Name */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-foreground">{t('name')}</label>
                        <Input
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder={t('namePlaceholder')}
                            className={errors.name ? 'border-destructive' : ''}
                        />
                        {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
                    </div>

                    {/* Description */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-foreground">{t('description')}</label>
                        <textarea
                            value={formData.description || ''}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            placeholder={t('descPlaceholder')}
                            className="w-full px-3 py-2 bg-input border border-border rounded-lg text-sm resize-none h-20"
                        />
                    </div>

                    {/* Colors Grid */}
                    <div className="grid grid-cols-2 gap-4">
                        <ColorInput
                            label={t('hairColor')}
                            value={formData.hairColor}
                            onChange={(v) => setFormData({ ...formData, hairColor: v })}
                        />
                        <ColorInput
                            label={t('eyeColor')}
                            value={formData.eyeColor}
                            onChange={(v) => setFormData({ ...formData, eyeColor: v })}
                        />
                        <ColorInput
                            label={t('skinTone')}
                            value={formData.skinTone}
                            onChange={(v) => setFormData({ ...formData, skinTone: v })}
                        />
                        <ColorInput
                            label={t('outfitPrimary')}
                            value={formData.outfits[0]?.primary || '#808080'}
                            onChange={(v) => updateOutfit(0, 'primary', v)}
                        />
                    </div>

                    {/* Features */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-foreground">{t('features')}</label>
                        <Input
                            value={formData.features || ''}
                            onChange={(e) => setFormData({ ...formData, features: e.target.value })}
                            placeholder={t('featuresPlaceholder')}
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('featuresHint')}
                        </p>
                    </div>
                </form>

                {/* Footer */}
                <div className="flex justify-end gap-3 px-6 py-4 border-t border-border bg-muted/30">
                    <Button variant="ghost" onClick={onCancel} disabled={isLoading}>
                        {t('cancel')}
                    </Button>
                    <Button variant="cosmic" onClick={handleSubmit} disabled={isLoading}>
                        {isLoading ? t('saving') : (initialData?.name ? t('update') : t('add'))}
                    </Button>
                </div>
            </div>
        </div>
    );
}

export default CharacterForm;
