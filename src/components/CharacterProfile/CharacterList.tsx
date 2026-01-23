'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui';
import { Plus, RefreshCw, Users, AlertCircle, BookOpen } from 'lucide-react';
import { CharacterCard, CharacterProfileData } from './CharacterCard';
import { CharacterForm, CharacterFormData } from './CharacterForm';
import { CharacterLibraryPicker } from './CharacterLibraryPicker';
import { useTranslations } from 'next-intl';

interface CharacterListProps {
    projectId: string;
    onRecolorize?: () => void;
    hasColoredPages?: boolean;
}

export function CharacterList({ projectId, onRecolorize, hasColoredPages = false }: CharacterListProps) {
    const tLibrary = useTranslations('characters.library');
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
