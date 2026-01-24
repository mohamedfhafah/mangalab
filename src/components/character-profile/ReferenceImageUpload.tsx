'use client';

import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui';
import { Upload, X, Loader2, Sparkles } from 'lucide-react';
import { CharacterProfileData } from './CharacterCard';
import { useTranslations } from 'next-intl';

interface ReferenceImageUploadProps {
    projectId: string;
    onCharactersExtracted: (characters: CharacterProfileData[]) => void;
}

interface UploadedRef {
    id: string;
    file: File;
    preview: string;
    status: 'pending' | 'uploading' | 'extracting' | 'done' | 'error';
    characters?: CharacterProfileData[];
}

export function ReferenceImageUpload({ projectId, onCharactersExtracted }: ReferenceImageUploadProps) {
    const t = useTranslations('characters.images');
    const [refs, setRefs] = useState<UploadedRef[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);

        const newRefs = files.map((file, i) => ({
            id: `ref-${Date.now()}-${i}`,
            file,
            preview: URL.createObjectURL(file),
            status: 'pending' as const,
        }));

        setRefs(prev => [...prev, ...newRefs]);
    };

    const removeRef = (id: string) => {
        setRefs(prev => {
            const ref = prev.find(r => r.id === id);
            if (ref) URL.revokeObjectURL(ref.preview);
            return prev.filter(r => r.id !== id);
        });
    };

    const handleExtract = async () => {
        if (refs.length === 0) return;

        setIsProcessing(true);
        const allCharacters: CharacterProfileData[] = [];

        for (const ref of refs) {
            setRefs(prev => prev.map(r => r.id === ref.id ? { ...r, status: 'uploading' } : r));

            try {
                const formData = new FormData();
                formData.append('files', ref.file);
                formData.append('extract', 'true');

                const response = await fetch(`/api/projects/${projectId}/references`, {
                    method: 'POST',
                    body: formData,
                });

                setRefs(prev => prev.map(r => r.id === ref.id ? { ...r, status: 'extracting' } : r));

                const data = await response.json();

                if (!response.ok) throw new Error(data.error);

                const extracted = data.extracted?.[0]?.characters || [];
                const characters = extracted.map((c: CharacterProfileData, i: number) => ({
                    ...c,
                    id: `extracted-${ref.id}-${i}`,
                }));

                setRefs(prev => prev.map(r => r.id === ref.id ? { ...r, status: 'done', characters } : r));
                allCharacters.push(...characters);
            } catch {
                setRefs(prev => prev.map(r => r.id === ref.id ? { ...r, status: 'error' } : r));
            }
        }

        setIsProcessing(false);

        if (allCharacters.length > 0) {
            onCharactersExtracted(allCharacters);
        }
    };

    const pendingCount = refs.filter(r => r.status === 'pending').length;
    const doneCount = refs.filter(r => r.status === 'done').length;

    return (
        <div className="space-y-4">
            {/* Upload Area */}
            <div
                onClick={() => fileInputRef.current?.click()}
                className="group relative border-2 border-dashed border-border rounded-xl p-6 hover:border-primary/50 transition-colors cursor-pointer bg-muted/30"
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                />
                <div className="text-center">
                    <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground group-hover:text-primary transition-colors" />
                    <p className="text-sm font-medium text-foreground">{t('title')}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                        {t('subtitle')}
                    </p>
                </div>
            </div>

            {/* Uploaded Refs Preview */}
            {refs.length > 0 && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{t('count', { count: refs.length })}</span>
                        {doneCount > 0 && (
                            <span className="text-green-500">{t('extracted', { count: doneCount })}</span>
                        )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        {refs.map(ref => (
                            <div key={ref.id} className="relative aspect-square rounded-lg overflow-hidden border border-border bg-muted">
                                <img src={ref.preview} alt="" className="w-full h-full object-cover" />

                                {/* Status Overlay */}
                                {ref.status !== 'done' && ref.status !== 'pending' && (
                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                        <Loader2 className="w-6 h-6 text-white animate-spin" />
                                    </div>
                                )}

                                {ref.status === 'done' && (
                                    <div className="absolute bottom-1 left-1 bg-green-500 text-white text-[10px] px-1.5 py-0.5 rounded font-bold">
                                        {t('chars', { count: ref.characters?.length || 0 })}
                                    </div>
                                )}

                                {ref.status === 'error' && (
                                    <div className="absolute inset-0 bg-red-500/30 flex items-center justify-center">
                                        <span className="text-white text-xs">{t('error')}</span>
                                    </div>
                                )}

                                {/* Remove Button */}
                                {!isProcessing && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); removeRef(ref.id); }}
                                        className="absolute top-1 right-1 p-1 bg-black/60 rounded-full hover:bg-red-500 transition-colors"
                                    >
                                        <X className="w-3 h-3 text-white" />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>

                    {/* Extract Button */}
                    {pendingCount > 0 && (
                        <Button
                            onClick={handleExtract}
                            disabled={isProcessing}
                            variant="cosmic"
                            className="w-full"
                        >
                            {isProcessing ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Sparkles className="w-4 h-4 mr-2" />
                            )}
                            {t('extract', { count: pendingCount })}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

export default ReferenceImageUpload;
