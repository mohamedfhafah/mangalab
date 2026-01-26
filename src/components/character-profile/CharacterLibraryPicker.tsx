'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CharacterCard, type CharacterProfileData } from './CharacterCard';
import { Button, Input } from '@/components/ui';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

interface CharacterLibraryPickerProps {
    open: boolean;
    onClose: () => void;
    onConfirm: (characters: CharacterProfileData[]) => void;
    title?: string;
    confirmLabel?: string;
    isLoading?: boolean;
}

export function CharacterLibraryPicker({
    open,
    onClose,
    onConfirm,
    title,
    confirmLabel,
    isLoading = false,
}: CharacterLibraryPickerProps) {
    const t = useTranslations('characters.library');
    const [profiles, setProfiles] = useState<CharacterProfileData[]>([]);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const resetSelection = useCallback(() => {
        setSelectedIds(new Set());
        setSearch('');
        setError('');
        setLoading(false);
    }, []);

    const loadLibrary = useCallback(async () => {
        setLoading(true);
        setError('');

        try {
            const res = await fetch('/api/characters/library');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to load library');
            setProfiles(data.profiles || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load library');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!open) return;
        void loadLibrary();
    }, [open, loadLibrary]);

    useEffect(() => {
        if (open) return;
        resetSelection();
    }, [open, resetSelection]);

    const filteredProfiles = useMemo(() => {
        if (!search.trim()) return profiles;
        const lower = search.toLowerCase();
        return profiles.filter(profile => {
            if (profile.name.toLowerCase().includes(lower)) return true;
            const aliases = profile.aliases || [];
            return aliases.some(alias => alias.toLowerCase().includes(lower));
        });
    }, [profiles, search]);

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const handleConfirm = () => {
        if (isLoading) return;
        const selected = profiles.filter(profile => selectedIds.has(profile.id));
        onConfirm(selected);
        setSelectedIds(new Set());
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-3xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-6 py-4 border-b border-border">
                    <div>
                        <h2 className="text-lg font-semibold text-foreground">{title || t('title')}</h2>
                        <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={isLoading}
                        className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('searchPlaceholder')}
                            className="pl-9"
                        />
                    </div>

                    {loading && (
                        <div className="flex items-center justify-center py-12">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
                        </div>
                    )}

                    {error && (
                        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                            {error}
                        </div>
                    )}

                    {!loading && !error && filteredProfiles.length === 0 && (
                        <div className="py-12 text-center text-muted-foreground">
                            <p className="text-sm">{t('empty')}</p>
                            <p className="text-xs mt-1">{t('emptyHint')}</p>
                        </div>
                    )}

                    {!loading && !error && filteredProfiles.length > 0 && (
                        <div className="grid gap-2">
                            {filteredProfiles.map(profile => (
                                <button
                                    key={profile.id}
                                    onClick={() => toggleSelect(profile.id)}
                                    className={cn(
                                        "text-left rounded-xl transition-all",
                                        selectedIds.has(profile.id)
                                            ? "ring-2 ring-primary"
                                            : "opacity-70 hover:opacity-100"
                                    )}
                                >
                                    <CharacterCard character={profile} compact />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/30">
                    <p className="text-sm text-muted-foreground">
                        {t('selectedCount', { count: selectedIds.size })}
                    </p>
                    <div className="flex gap-3">
                        <Button variant="ghost" onClick={onClose} disabled={isLoading}>
                            {t('cancel')}
                        </Button>
                        <Button
                            variant="cosmic"
                            onClick={handleConfirm}
                            disabled={selectedIds.size === 0 || isLoading}
                        >
                            {confirmLabel || t('confirm')}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default CharacterLibraryPicker;
