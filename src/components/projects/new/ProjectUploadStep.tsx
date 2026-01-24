"use client";

import { Button, Card } from '@/components/ui';
import FileUpload, { UploadedFile } from '@/components/common/FileUpload';
import { ArrowRight, Check, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ExtractedPage } from './types';
import { useTranslations } from 'next-intl';

interface ProjectUploadStepProps {
    isProcessing: boolean;
    extractedPages: ExtractedPage[];
    selectedPagesCount: number;
    onFilesChange: (files: UploadedFile[]) => void;
    onTogglePage: (pageId: string) => void;
    onSelectAll: () => void;
    onDeselectAll: () => void;
    onCancel: () => void;
    onContinue: () => void;
}

export function ProjectUploadStep({
    isProcessing,
    extractedPages,
    selectedPagesCount,
    onFilesChange,
    onTogglePage,
    onSelectAll,
    onDeselectAll,
    onCancel,
    onContinue,
}: ProjectUploadStepProps) {
    const t = useTranslations('projects.new.upload');

    return (
        <Card variant="glass" className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 bg-card/60 border-border">
            <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-primary/20">
                    <Upload size={32} className="text-primary" />
                </div>
                <h1 className="text-3xl font-display font-bold text-foreground">{t('title')}</h1>
                <p className="text-muted-foreground">{t('subtitle')}</p>
            </div>

            <FileUpload
                onFilesChange={onFilesChange}
                maxFiles={50}
                maxSize={50 * 1024 * 1024}
            />

            {isProcessing && (
                <div className="flex flex-col items-center justify-center py-8 gap-4">
                    <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                    <span className="text-sm font-medium text-primary animate-pulse">{t('processing')}</span>
                </div>
            )}

            {extractedPages.length > 0 && !isProcessing && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="text-sm font-medium text-muted-foreground">
                            <span className="text-foreground">{t('selected', { count: selectedPagesCount })}</span>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={onSelectAll} className="text-xs font-medium text-primary hover:text-primary/80 transition-colors">{t('selectAll')}</button>
                            <span className="text-muted-foreground">|</span>
                            <button onClick={onDeselectAll} className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">{t('deselectAll')}</button>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[400px] overflow-y-auto p-2 bg-muted/30 rounded-xl border border-border/50">
                        {extractedPages.map((page) => (
                            <div
                                key={page.id}
                                className={cn(
                                    "group relative aspect-[2/3] rounded-lg overflow-hidden cursor-pointer transition-all duration-200 border-2",
                                    page.isSelected
                                        ? "border-primary ring-2 ring-primary/20"
                                        : "border-transparent opacity-60 hover:opacity-100"
                                )}
                                onClick={() => onTogglePage(page.id)}
                            >
                                <img src={page.preview} alt={`Page ${page.pageNumber}`} className="w-full h-full object-cover" />
                                {page.isSelected && (
                                    <div className="absolute inset-0 bg-primary/20 flex items-center justify-center backdrop-blur-[1px]">
                                        <div className="bg-primary text-white rounded-full p-1 shadow-lg">
                                            <Check size={14} strokeWidth={3} />
                                        </div>
                                    </div>
                                )}
                                <div className="absolute bottom-1 right-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">
                                    {page.pageNumber}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-border/50">
                <Button variant="ghost" onClick={onCancel}>{t('cancel')}</Button>
                <Button
                    variant="cosmic"
                    onClick={onContinue}
                    disabled={selectedPagesCount === 0}
                    icon={ArrowRight}
                >
                    {t('continue')}
                </Button>
            </div>
        </Card>
    );
}
