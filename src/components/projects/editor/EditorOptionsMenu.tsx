"use client";

import {
    Sparkles, Palette, RotateCcw,
    Trash2, Languages, Lock, SlidersHorizontal, Users, X
} from 'lucide-react';
import type { ElementType } from 'react';
import type { EditorProject } from './types';
import { useTranslations } from 'next-intl';

interface EditorOptionsMenuProps {
    project: EditorProject;
    isProPlus: boolean;
    onClose: () => void;
    onOpenMagic: () => void;
    onOpenStyle: () => void;
    onOpenSettings: () => void;
    onOpenColors: () => void;
    onRegenerate: () => void;
    onTranslate: () => void;
    onColorize: () => void;
    onDelete: () => void;
}

export function EditorOptionsMenu({
    project,
    isProPlus,
    onClose,
    onOpenMagic,
    onOpenStyle,
    onOpenSettings,
    onOpenColors,
    onRegenerate,
    onTranslate,
    onColorize,
    onDelete,
}: EditorOptionsMenuProps) {
    const t = useTranslations('projects.editor.options');
    const tModals = useTranslations('projects.editor.modals');
    const tGlobal = useTranslations('projects.new.settings');
    const effectiveModel = project.aiModel === 'PRO' || project.resolution !== 'HD' ? 'PRO' : 'FLASH';
    const resolutionLabel = tGlobal(`resolutions.${project.resolution}.label`);

    type MenuItem = {
        label: string;
        icon: ElementType;
        onClick: () => void;
        color: string;
        bg: string;
        requires?: 'PRO_PLUS';
    };

    const menuItems: MenuItem[] = [
        {
            label: tModals('magic.title'),
            icon: Sparkles,
            onClick: onOpenMagic,
            color: 'text-purple-400',
            bg: 'hover:bg-purple-500/10',
            requires: 'PRO_PLUS' as const
        },
        {
            label: tModals('style.title'),
            icon: Palette,
            onClick: onOpenStyle,
            color: 'text-secondary',
            bg: 'hover:bg-secondary/10'
        },
        {
            label: t('rerunSettings'),
            icon: SlidersHorizontal,
            onClick: onOpenSettings,
            color: 'text-amber-400',
            bg: 'hover:bg-amber-500/10'
        },
        {
            label: tGlobal('colorize.title'),
            icon: Palette,
            onClick: onColorize,
            color: 'text-primary',
            bg: 'hover:bg-primary/10'
        },
        {
            label: t('characterColors'),
            icon: Users,
            onClick: onOpenColors,
            color: 'text-emerald-400',
            bg: 'hover:bg-emerald-500/10'
        },
        {
            label: tGlobal('translate.title'),
            icon: Languages,
            onClick: onTranslate,
            color: 'text-cyan-400',
            bg: 'hover:bg-cyan-500/10'
        },
        {
            label: t('regenerate'),
            icon: RotateCcw,
            onClick: onRegenerate,
            color: 'text-zinc-400',
            bg: 'hover:bg-zinc-500/10'
        },
    ];

    return (
        <>
            <div className="fixed inset-0 z-40" onClick={onClose} />
            <div className="absolute right-0 top-full mt-2 w-64 bg-card border border-border rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="p-2 border-b border-border/50 flex items-center justify-between px-4">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{t('title')}</span>
                    <button onClick={onClose} className="text-muted-foreground hover:text-white"><X size={14} /></button>
                </div>
                <div className="px-4 py-2 border-b border-border/50 text-[10px] uppercase tracking-widest text-muted-foreground flex items-center justify-between">
                    <span>{t('model')}</span>
                    <span className="text-foreground">{effectiveModel} • {resolutionLabel}</span>
                </div>
                <div className="p-1">
                    {menuItems.map((item, idx) => {
                        const isLocked = item.requires === 'PRO_PLUS' && !isProPlus;
                        return (
                        <button
                            key={idx}
                            onClick={() => { item.onClick(); onClose(); }}
                            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-left transition-all ${item.bg} group ${isLocked ? 'opacity-70' : ''}`}
                            aria-disabled={isLocked}
                        >
                            <item.icon size={16} className={`${item.color} group-hover:scale-110 transition-transform`} />
                            <span className="text-foreground/80 group-hover:text-foreground transition-colors">{item.label}</span>
                            {isLocked && (
                                <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                                    <Lock size={10} />
                                    Pro+
                                </span>
                            )}
                        </button>
                        );
                    })}
                    <div className="h-px bg-border/50 my-1 mx-2" />
                    <button
                        onClick={() => { onDelete(); onClose(); }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-left hover:bg-red-500/10 group group"
                    >
                        <Trash2 size={16} className="text-red-500 group-hover:scale-110 transition-transform" />
                        <span className="text-red-500/80 group-hover:text-red-500 transition-colors">{t('delete')}</span>
                    </button>
                </div>
            </div>
        </>
    );
}
