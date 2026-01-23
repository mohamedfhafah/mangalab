'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { AlertCircle, GitMerge, Plus, RefreshCw, Users } from 'lucide-react';
import { CharacterCard, type CharacterProfileData } from './CharacterCard';
import { CharacterForm, type CharacterFormData } from './CharacterForm';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

type DuplicateGroup = {
    primary: CharacterProfileData;
    candidates: CharacterProfileData[];
    reason: string;
};

export function CharacterLibraryManager() {
    const t = useTranslations('characters.library');
    const [profiles, setProfiles] = useState<CharacterProfileData[]>([]);
    const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<CharacterProfileData | null>(null);
    const [saving, setSaving] = useState(false);

    const fetchLibrary = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/characters/library?includeDuplicates=true');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to load library');
            setProfiles(data.profiles || []);
            setDuplicates(data.duplicates || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load library');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchLibrary();
    }, [fetchLibrary]);

    const handleAdd = async (formData: CharacterFormData) => {
        setSaving(true);
        try {
            const res = await fetch('/api/characters/library', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to create character');
            setProfiles(prev => [data.profile, ...prev]);
            setShowForm(false);
            fetchLibrary();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to create character');
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = async (formData: CharacterFormData) => {
        if (!editing) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/characters/library/${editing.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to update character');
            setProfiles(prev => prev.map(profile => profile.id === editing.id ? data.profile : profile));
            setEditing(null);
            fetchLibrary();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to update character');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm(t('deleteConfirm'))) return;
        try {
            const res = await fetch(`/api/characters/library/${id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to delete');
            }
            setProfiles(prev => prev.filter(profile => profile.id !== id));
            fetchLibrary();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to delete character');
        }
    };

    const handleMerge = async (group: DuplicateGroup) => {
        try {
            const res = await fetch('/api/characters/library/merge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    primaryId: group.primary.id,
                    mergeIds: group.candidates.map(candidate => candidate.id),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to merge');
            setProfiles(prev => prev.filter(profile => !data.mergedIds.includes(profile.id)));
            fetchLibrary();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to merge characters');
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-primary" />
                    <h2 className="font-semibold text-foreground">{t('title')}</h2>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={fetchLibrary}>
                        <RefreshCw className="w-4 h-4 mr-1" />
                        {t('refresh')}
                    </Button>
                    <Button variant="cosmic" size="sm" onClick={() => setShowForm(true)}>
                        <Plus className="w-4 h-4 mr-1" />
                        {t('add')}
                    </Button>
                </div>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                    {error}
                </div>
            )}

            {duplicates.length > 0 && (
                <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-4">
                    <div className="flex items-center gap-2 text-amber-400 font-semibold">
                        <AlertCircle className="w-4 h-4" />
                        <span>{t('mergeTitle')}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{t('mergeSubtitle')}</p>
                    <div className="space-y-4">
                        {duplicates.map((group, index) => (
                            <div key={`${group.primary.id}-${index}`} className="grid gap-3 md:grid-cols-[1fr_auto]">
                                <div className="space-y-2">
                                    <div className="text-xs text-muted-foreground">
                                        {t('mergeLabel', { name: group.primary.name })}
                                    </div>
                                    <div className="grid gap-2 md:grid-cols-2">
                                        <div className={cn("rounded-xl border border-border/50 p-2")}>
                                            <CharacterCard character={group.primary} compact />
                                        </div>
                                        <div className="space-y-2">
                                            {group.candidates.map(candidate => (
                                                <div key={candidate.id} className="rounded-xl border border-border/50 p-2">
                                                    <CharacterCard character={candidate} compact />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex md:flex-col gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleMerge(group)}
                                    >
                                        <GitMerge className="w-4 h-4 mr-1" />
                                        {t('mergeButton')}
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {profiles.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground border border-dashed border-border rounded-2xl">
                    <p>{t('empty')}</p>
                    <p className="text-sm mt-2">{t('emptyHint')}</p>
                </div>
            ) : (
                <div className="grid gap-2">
                    {profiles.map(profile => (
                        <CharacterCard
                            key={profile.id}
                            character={profile}
                            onEdit={() => setEditing(profile)}
                            onDelete={handleDelete}
                        />
                    ))}
                </div>
            )}

            {showForm && (
                <CharacterForm
                    onSubmit={handleAdd}
                    onCancel={() => setShowForm(false)}
                    isLoading={saving}
                />
            )}

            {editing && (
                <CharacterForm
                    initialData={editing}
                    onSubmit={handleEdit}
                    onCancel={() => setEditing(null)}
                    isLoading={saving}
                    title={t('editTitle')}
                />
            )}
        </div>
    );
}

export default CharacterLibraryManager;
