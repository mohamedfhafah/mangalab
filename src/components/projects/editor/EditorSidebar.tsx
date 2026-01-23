'use client';

import { AlertTriangle, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { EditorPage } from './types';
import { getProcessedImageUrl } from './utils';
import { getQaFlags } from './qa';
import { useTranslations } from 'next-intl';

interface EditorSidebarProps {
    pages: EditorPage[];
    selectedPageId: string | null;
    loadedThumbnails: Set<string>;
    onSelectPage: (page: EditorPage) => void;
    onThumbnailLoad: (pageId: string) => void;
}

export function EditorSidebar({
    pages,
    selectedPageId,
    loadedThumbnails,
    onSelectPage,
    onThumbnailLoad
}: EditorSidebarProps) {
    const t = useTranslations('projects.editor.sidebar');

    return (
        <div className="w-64 border-r border-white/5 flex flex-col bg-zinc-900/40 backdrop-blur-sm">
            <div className="p-4 border-b border-white/5 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-500">{t('pages')}</h4>
                <Layers size={14} className="text-zinc-500" />
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-3">
                {pages.map((page) => {
                    const qaFlags = getQaFlags(page);
                    const qaCount = qaFlags.length;

                    return (
                        <div
                            key={page.id}
                            className={cn(
                                "group relative aspect-[2/3] rounded-lg overflow-hidden cursor-pointer transition-all duration-200 border-2",
                                selectedPageId === page.id
                                    ? "border-primary ring-2 ring-primary/20 bg-zinc-800 shadow-lg shadow-primary/10"
                                    : "border-transparent hover:border-white/10 bg-zinc-900"
                            )}
                            onClick={() => onSelectPage(page)}
                        >
                            {/* Skeleton loader */}
                            {!loadedThumbnails.has(page.id) && (
                                <div className="absolute inset-0 bg-zinc-800 animate-pulse" />
                            )}

                            <img
                                src={getProcessedImageUrl(page)}
                                alt={`Page ${page.pageNumber}`}
                                loading="lazy"
                                onLoad={() => onThumbnailLoad(page.id)}
                                className={cn(
                                    "w-full h-full object-cover transition-opacity duration-300",
                                    loadedThumbnails.has(page.id) ? "opacity-100 group-hover:scale-105" : "opacity-0"
                                )}
                            />

                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60" />

                            {qaCount > 0 && (
                                <div className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-amber-500/90 text-black text-[9px] font-bold px-1.5 py-0.5 shadow">
                                    <AlertTriangle size={10} />
                                    {qaCount}
                                </div>
                            )}

                            <div className="absolute bottom-2 left-2 right-2 flex justify-between items-end">
                                <span className="font-mono text-[10px] font-bold text-white bg-black/50 px-1.5 py-0.5 rounded backdrop-blur-sm">
                                    {page.pageNumber}
                                </span>

                                <div className="flex items-center gap-1">
                                    {page.status === 'PROCESSING' && (
                                        <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse shadow-[0_0_8px_rgba(var(--primary),0.5)]" />
                                    )}
                                    <span className="text-[10px]">
                                        {page.status === 'PENDING' ? '⏳' :
                                            page.status === 'COMPLETED' ? '✅' :
                                                page.status === 'PROCESSING' ? '⚡' : '❌'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
