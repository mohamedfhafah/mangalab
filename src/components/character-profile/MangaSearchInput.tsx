'use client';

import React, { useState } from 'react';
import { Button, Input } from '@/components/ui';
import { Search, Sparkles, Loader2 } from 'lucide-react';
import { CharacterCard, CharacterProfileData } from './CharacterCard';
import { InlineErrorHelp } from '@/components/common/InlineErrorHelp';
import { useTranslations } from 'next-intl';

interface SearchResult {
    seriesName: string;
    artStyle?: string;
    characters: CharacterProfileData[];
}

interface MangaSearchInputProps {
    projectId: string;
    onCharactersFound: (characters: CharacterProfileData[]) => void;
}

export function MangaSearchInput({ projectId, onCharactersFound }: MangaSearchInputProps) {
    const t = useTranslations('characters.search');
    const [query, setQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [result, setResult] = useState<SearchResult | null>(null);
    const [error, setError] = useState('');
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [useImageColors, setUseImageColors] = useState(true);
    const [mediaType, setMediaType] = useState<'auto' | 'anime' | 'manga'>('auto');

    const handleSearch = async () => {
        if (!query.trim()) return;

        setIsSearching(true);
        setError('');
        setResult(null);

        try {
            const response = await fetch(`/api/projects/${projectId}/characters/from-search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: query.trim(), maxCharacters: 10, useImageColors, mediaType }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || t('error'));
            }

            // Add temporary unique IDs for selection
            const characters = data.characters.map((c: CharacterProfileData, i: number) => ({
                ...c,
                id: `search-${Date.now()}-${i}`,
            }));

            setResult({
                seriesName: data.seriesName,
                artStyle: data.artStyle,
                characters,
            });

            // Select all by default
            setSelectedIds(new Set(characters.map((c: CharacterProfileData) => c.id)));
        } catch (err) {
            setError(err instanceof Error ? err.message : t('error'));
        } finally {
            setIsSearching(false);
        }
    };

    const toggleSelect = (id: string) => {
        const newSelected = new Set(selectedIds);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedIds(newSelected);
    };

    const handleConfirm = () => {
        if (!result) return;
        const selected = result.characters.filter(c => selectedIds.has(c.id));
        onCharactersFound(selected);
    };

    return (
        <div className="space-y-4">
            {/* Search Input */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('placeholder')}
                        className="pl-10"
                        onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    />
                </div>
                <Button
                    onClick={handleSearch}
                    disabled={isSearching || !query.trim()}
                    variant="cosmic"
                >
                    {isSearching ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                        <>
                            <Sparkles className="w-4 h-4 mr-2" />
                            {t('button')}
                        </>
                    )}
                </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs font-medium text-muted-foreground">{t('mediaType.label')}</label>
                <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as 'auto' | 'anime' | 'manga')}
                    className="bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                    <option value="auto">{t('mediaType.auto')}</option>
                    <option value="anime">{t('mediaType.anime')}</option>
                    <option value="manga">{t('mediaType.manga')}</option>
                </select>
            </div>

            <label className="flex items-start gap-3 text-xs text-muted-foreground">
                <input
                    type="checkbox"
                    checked={useImageColors}
                    onChange={(e) => setUseImageColors(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-border bg-input text-primary focus:ring-primary"
                />
                <span>
                    <span className="font-medium text-foreground">{t('imageColors.label')}</span>
                    <span className="block text-[11px] text-muted-foreground">
                        {t('imageColors.hint')}
                    </span>
                </span>
            </label>

            {/* Error */}
            {error && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                    <p>{error}</p>
                    <InlineErrorHelp error={error} />
                </div>
            )}

            {/* Results */}
            {result && (
                <div className="space-y-4">
                    {/* Series Info */}
                    <div className="p-4 rounded-xl bg-primary/5 border border-primary/20">
                        <h3 className="font-semibold text-foreground">{result.seriesName}</h3>
                        {result.artStyle && (
                            <p className="text-sm text-muted-foreground mt-1">
                                {t('artStyle', { style: result.artStyle })}
                            </p>
                        )}
                        <p className="text-sm text-muted-foreground mt-1">
                            {t('foundCount', { count: result.characters.length })}
                        </p>
                    </div>

                    {/* Character Selection */}
                    <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">
                            {t('selectTitle', { count: selectedIds.size })}
                        </p>
                        <div className="grid gap-2 max-h-64 overflow-y-auto p-1">
                            {result.characters.map((character) => (
                                <div
                                    key={character.id}
                                    onClick={() => toggleSelect(character.id)}
                                    className={`cursor-pointer transition-all rounded-xl ${selectedIds.has(character.id)
                                        ? 'ring-2 ring-primary'
                                        : 'opacity-60 hover:opacity-80'
                                        }`}
                                >
                                    <CharacterCard character={character} compact />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Confirm Button */}
                    <Button
                        onClick={handleConfirm}
                        disabled={selectedIds.size === 0}
                        className="w-full"
                        variant="cosmic"
                    >
                        {t('confirm', { count: selectedIds.size, s: selectedIds.size !== 1 ? 's' : '' })}
                    </Button>
                </div>
            )}
        </div>
    );
}

export default MangaSearchInput;
