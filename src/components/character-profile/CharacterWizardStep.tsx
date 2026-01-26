'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui';
import { Search, ImageIcon, FileText, Edit3, ChevronRight, Users, Diamond, BookOpen } from 'lucide-react';
import { CharacterCard, CharacterProfileData, CharacterFormData, CharacterForm } from './index';
import { MangaSearchInput } from './MangaSearchInput';
import { UltraAnalysisModal } from './UltraAnalysisModal';
import { ReferenceImageUpload } from './ReferenceImageUpload';
import { CharacterLibraryPicker } from './CharacterLibraryPicker';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations } from 'next-intl';
import { ULTRA_ANALYSIS_CREDITS } from '@/lib/billing/pricing';

const logger = createLogger('character-wizard');

type InputMethod = 'search' | 'images' | 'text' | 'manual' | 'library' | null;

interface CharacterWizardStepProps {
    projectId: string;
    onNext: (characters: CharacterProfileData[]) => void;
    onSkip: () => void;
}

export function CharacterWizardStep({ projectId, onNext, onSkip }: CharacterWizardStepProps) {
    const t = useTranslations('characters.wizard');
    const ultraPriceLabel = t('ultra.price', { count: ULTRA_ANALYSIS_CREDITS });
    const [method, setMethod] = useState<InputMethod>(null);
    const [characters, setCharacters] = useState<CharacterProfileData[]>([]);
    const [showForm, setShowForm] = useState(false);
    const [showUltraModal, setShowUltraModal] = useState(false);
    const [showLibraryPicker, setShowLibraryPicker] = useState(false);
    const [textInput, setTextInput] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    const methods = [
        { id: 'search' as const, icon: Search, label: t('methods.search.label'), desc: t('methods.search.desc'), recommended: true },
        { id: 'images' as const, icon: ImageIcon, label: t('methods.images.label'), desc: t('methods.images.desc') },
        { id: 'text' as const, icon: FileText, label: t('methods.text.label'), desc: t('methods.text.desc') },
        { id: 'manual' as const, icon: Edit3, label: t('methods.manual.label'), desc: t('methods.manual.desc') },
        { id: 'library' as const, icon: BookOpen, label: t('methods.library.label'), desc: t('methods.library.desc') },
    ];

    const handleAddFromSearch = (found: CharacterProfileData[]) => {
        setCharacters(prev => [...prev, ...found]);
        setMethod(null);
    };

    const handleAddManual = (data: CharacterFormData) => {
        const aliases = data.aliases
            ? data.aliases.split(/[,\n;]+/).map(alias => alias.trim()).filter(Boolean)
            : [];
        setCharacters(prev => [...prev, { ...data, aliases, id: `new-${Date.now()}`, outfits: data.outfits }]);
        setShowForm(false);
    };

    const handleAddFromLibrary = (selected: CharacterProfileData[]) => {
        if (selected.length === 0) {
            setShowLibraryPicker(false);
            return;
        }

        setCharacters(prev => {
            const existingNames = new Set(prev.map(char => char.name.toLowerCase()));
            const existingIds = new Set(prev.map(char => char.id));
            const next = selected.filter(char =>
                !existingIds.has(char.id) && !existingNames.has(char.name.toLowerCase())
            );
            return next.length > 0 ? [...prev, ...next] : prev;
        });
        setShowLibraryPicker(false);
    };

    const handleRemove = (id: string) => {
        setCharacters(prev => prev.filter(c => c.id !== id));
    };

    const handleTextParse = async () => {
        if (!textInput.trim()) return;

        setIsProcessing(true);
        try {
            const response = await fetch(`/api/projects/${projectId}/characters/from-text`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ description: textInput }),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            const parsed = data.parsed.map((c: CharacterProfileData, i: number) => ({
                ...c,
                id: `parsed-${Date.now()}-${i}`,
            }));

            setCharacters(prev => [...prev, ...parsed]);
            setTextInput('');
            setMethod(null);
        } catch (err) {
            logger.error('Failed to parse character text', err);
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="text-center space-y-2">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-2">
                    <Users className="w-6 h-6 text-primary" />
                </div>
                <h2 className="text-2xl font-bold text-foreground">{t('title')}</h2>
                <p className="text-muted-foreground max-w-md mx-auto">
                    {t('subtitle')}
                </p>
            </div>

            {/* Current Characters */}
            {characters.length > 0 && (
                <div className="p-4 rounded-xl bg-card/60 border border-border space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-foreground">
                            {t('addedCount', { count: characters.length })}
                        </p>
                        <Button variant="ghost" size="sm" onClick={() => setMethod(null)}>
                            {t('addMore')}
                        </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {characters.map(char => (
                            <CharacterCard
                                key={char.id}
                                character={char}
                                compact
                                onDelete={handleRemove}
                            />
                        ))}
                    </div>
                </div>
            )}

            {/* Method Selection */}
            {method === null && (
                <div className="space-y-4">
                    {/* Ultra Analysis Premium Button */}
                    <button
                        onClick={() => setShowUltraModal(true)}
                        className="w-full p-4 rounded-xl bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-amber-500/10 border border-purple-500/30 hover:border-purple-500/50 transition-all text-left group"
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                                    <Diamond className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <p className="font-semibold text-foreground flex items-center gap-2">
                                        💎 {t('ultra.title')}
                                        <span className="text-xs px-2 py-0.5 bg-purple-500/20 text-purple-400 rounded-full">{t('ultra.accuracy')}</span>
                                    </p>
                                    <p className="text-sm text-muted-foreground">{t('ultra.desc')}</p>
                                </div>
                            </div>
                            <span className="text-sm font-bold text-purple-400">{ultraPriceLabel}</span>
                        </div>
                    </button>

                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <div className="flex-1 h-px bg-border" />
                        <span>{t('orFree')}</span>
                        <div className="flex-1 h-px bg-border" />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        {methods.map(m => (
                            <button
                                key={m.id}
                                onClick={() => {
                                    if (m.id === 'library') {
                                        setShowLibraryPicker(true);
                                        return;
                                    }
                                    setMethod(m.id);
                                }}
                                className="relative p-4 rounded-xl bg-card/60 border border-border hover:border-primary/30 transition-all text-left group"
                            >
                                {m.recommended && (
                                    <span className="absolute -top-2 -right-2 px-2 py-0.5 bg-primary text-primary-foreground text-xs rounded-full">
                                        {t('recommended')}
                                    </span>
                                )}
                                <m.icon className="w-5 h-5 text-primary mb-2" />
                                <p className="font-medium text-foreground">{m.label}</p>
                                <p className="text-sm text-muted-foreground">{m.desc}</p>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Search Method */}
            {method === 'search' && (
                <div className="p-4 rounded-xl bg-card/60 border border-border space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-medium text-foreground flex items-center gap-2">
                            <Search className="w-4 h-4" />
                            {t('methods.search.label')}
                        </h3>
                        <Button variant="ghost" size="sm" onClick={() => setMethod(null)}>
                            {t('back')}
                        </Button>
                    </div>
                    <MangaSearchInput projectId={projectId} onCharactersFound={handleAddFromSearch} />
                </div>
            )}

            {/* Images Method */}
            {method === 'images' && (
                <div className="p-4 rounded-xl bg-card/60 border border-border space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-medium text-foreground flex items-center gap-2">
                            <ImageIcon className="w-4 h-4" />
                            {t('methods.images.label')}
                        </h3>
                        <Button variant="ghost" size="sm" onClick={() => setMethod(null)}>
                            {t('back')}
                        </Button>
                    </div>
                    <ReferenceImageUpload
                        projectId={projectId}
                        onCharactersExtracted={(chars) => {
                            setCharacters(prev => [...prev, ...chars]);
                            setMethod(null);
                        }}
                    />
                </div>
            )}

            {/* Text Method */}
            {method === 'text' && (
                <div className="p-4 rounded-xl bg-card/60 border border-border space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-medium text-foreground flex items-center gap-2">
                            <FileText className="w-4 h-4" />
                            {t('parse.title')}
                        </h3>
                        <Button variant="ghost" size="sm" onClick={() => setMethod(null)}>
                            {t('back')}
                        </Button>
                    </div>
                    <textarea
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder={t('parse.placeholder')}
                        className="w-full h-32 px-3 py-2 bg-input border border-border rounded-lg text-sm resize-none"
                    />
                    <Button onClick={handleTextParse} disabled={!textInput.trim() || isProcessing} variant="cosmic">
                        {isProcessing ? t('parse.parsing') : t('parse.button')}
                    </Button>
                </div>
            )}

            {/* Manual Method */}
            {method === 'manual' && (
                <div className="p-4 rounded-xl bg-card/60 border border-border space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-medium text-foreground flex items-center gap-2">
                            <Edit3 className="w-4 h-4" />
                            {t('methods.manual.label')}
                        </h3>
                        <Button variant="ghost" size="sm" onClick={() => setMethod(null)}>
                            {t('back')}
                        </Button>
                    </div>
                    <Button onClick={() => setShowForm(true)} variant="outline" className="w-full">
                        {t('addMore')}
                    </Button>
                </div>
            )}

            {/* Form Modal */}
            {showForm && (
                <CharacterForm
                    onSubmit={handleAddManual}
                    onCancel={() => setShowForm(false)}
                />
            )}

            {/* Ultra Analysis Modal */}
            {showUltraModal && (
                <UltraAnalysisModal
                    projectId={projectId}
                    onComplete={(profiles) => {
                        setCharacters(prev => [...prev, ...profiles]);
                        setShowUltraModal(false);
                    }}
                    onCancel={() => setShowUltraModal(false)}
                />
            )}

            <CharacterLibraryPicker
                open={showLibraryPicker}
                onClose={() => setShowLibraryPicker(false)}
                onConfirm={handleAddFromLibrary}
                confirmLabel={t('methods.library.confirm')}
            />

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
                <Button variant="ghost" onClick={onSkip}>
                    {t('skip')}
                </Button>
                <Button
                    onClick={() => onNext(characters)}
                    variant="cosmic"
                    disabled={characters.length === 0}
                >
                    {t('continue')}
                    <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
            </div>
        </div>
    );
}

export default CharacterWizardStep;
