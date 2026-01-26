'use client';

import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
    deriveColorMetaFromValues,
    DEFAULT_COLOR,
    type CharacterSource,
    type ColorMeta,
} from '@/lib/characters/character-profile';

interface Outfit {
    name: string;
    primary: string;
    secondary?: string;
}

export interface CharacterProfileData {
    id: string;
    name: string;
    description?: string;
    aliases?: string[];
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Outfit[];
    features?: string;
    referenceImageUrl?: string;
    sources?: CharacterSource[];
    colorMeta?: ColorMeta | null;
}

interface CharacterCardProps {
    character: CharacterProfileData;
    onEdit?: (id: string) => void;
    onDelete?: (id: string) => void;
    compact?: boolean;
}

function ColorDot({
    color,
    label,
    explicit,
}: {
    color: string;
    label: string;
    explicit: boolean;
}) {
    const displayColor = explicit ? color : DEFAULT_COLOR;
    return (
        <div className="flex items-center gap-1.5" title={`${label}: ${explicit ? color : 'unknown'}`}>
            <div
                className={`w-4 h-4 rounded-full border-2 shadow-sm ${explicit ? 'border-white/30' : 'border-dashed border-white/20'
                    }`}
                style={{ backgroundColor: displayColor || DEFAULT_COLOR }}
            />
            <span className="text-[10px] text-muted-foreground uppercase tracking-wide">
                {label}
            </span>
        </div>
    );
}

function formatNote(note?: string | null) {
    if (!note) return '';
    const trimmed = note.trim();
    if (!trimmed) return '';
    return trimmed.length > 36 ? `${trimmed.slice(0, 33)}...` : trimmed;
}

function SourcesLine({ sources, label }: { sources?: CharacterSource[]; label: string }) {
    if (!sources || sources.length === 0) return null;
    return (
        <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
            <span>{label}:</span>
            {sources.map((source, index) => {
                const note = formatNote(source.note);
                const label = note ? `${source.source} (${note})` : source.source;
                const content = source.url ? (
                    <a
                        key={`${label}-${index}`}
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline decoration-dotted hover:text-foreground"
                        title={source.note || label}
                    >
                        {label}
                    </a>
                ) : (
                    <span key={`${label}-${index}`} title={source.note || label}>
                        {label}
                    </span>
                );
                return (
                    <React.Fragment key={`${label}-${index}`}>
                        {index > 0 && <span className="opacity-40">•</span>}
                        {content}
                    </React.Fragment>
                );
            })}
        </div>
    );
}

export function CharacterCard({ character, onEdit, onDelete, compact = false }: CharacterCardProps) {
    const t = useTranslations('characters.card');
    const defaultOutfit = character.outfits?.[0];
    const meta = deriveColorMetaFromValues({
        hairColor: character.hairColor,
        eyeColor: character.eyeColor,
        skinTone: character.skinTone,
        outfits: character.outfits,
        colorMeta: character.colorMeta,
    });
    const sourcesLabel = t('sources');
    const aliases = (character.aliases || []).filter(alias => alias.trim().length > 0);

    // Compact view - horizontal row with color dots
    if (compact) {
        return (
            <div className="group flex items-center gap-3 p-2.5 rounded-lg bg-card/40 border border-border/30 hover:border-primary/30 hover:bg-card/60 transition-all">
                {/* Avatar */}
                {character.referenceImageUrl ? (
                    <img
                        src={character.referenceImageUrl}
                        alt={character.name}
                        className="w-10 h-10 rounded-lg object-cover border border-border shrink-0"
                    />
                ) : (
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-border shrink-0">
                        <span className="text-lg font-bold text-primary">
                            {character.name.charAt(0).toUpperCase()}
                        </span>
                    </div>
                )}

                {/* Info */}
                <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-foreground truncate">
                        {character.name}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                        <div
                            className="w-3 h-3 rounded-full border border-white/20"
                            style={{ backgroundColor: meta.hairColor.explicit ? character.hairColor : DEFAULT_COLOR }}
                            title={`${t('hair')}: ${meta.hairColor.explicit ? character.hairColor : 'unknown'}`}
                        />
                        <div
                            className="w-3 h-3 rounded-full border border-white/20"
                            style={{ backgroundColor: meta.eyeColor.explicit ? character.eyeColor : DEFAULT_COLOR }}
                            title={`${t('eyes')}: ${meta.eyeColor.explicit ? character.eyeColor : 'unknown'}`}
                        />
                        <div
                            className="w-3 h-3 rounded-full border border-white/20"
                            style={{ backgroundColor: meta.skinTone.explicit ? character.skinTone : DEFAULT_COLOR }}
                            title={`${t('skin')}: ${meta.skinTone.explicit ? character.skinTone : 'unknown'}`}
                        />
                        {defaultOutfit && (
                            <div
                                className="w-3 h-3 rounded-full border border-white/20"
                                style={{ backgroundColor: meta.outfits.explicit ? defaultOutfit.primary : DEFAULT_COLOR }}
                                title={`${t('outfit')}: ${meta.outfits.explicit ? defaultOutfit.primary : 'unknown'}`}
                            />
                        )}
                    </div>
                    <SourcesLine sources={character.sources} label={sourcesLabel} />
                </div>

                {/* Delete Button */}
                {onDelete && (
                    <button
                        onClick={() => onDelete(character.id)}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all shrink-0"
                        title={t('delete')}
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
        );
    }

    // Full view - single column optimized for sidebar
    return (
        <div className="group relative p-3 rounded-xl bg-card/50 border border-border/40 hover:border-primary/30 hover:bg-card/70 transition-all">
            {/* Header Row */}
            <div className="flex items-center gap-3 mb-3">
                {/* Avatar */}
                {character.referenceImageUrl ? (
                    <img
                        src={character.referenceImageUrl}
                        alt={character.name}
                        className="w-12 h-12 rounded-lg object-cover border border-border shrink-0"
                    />
                ) : (
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center border border-border shrink-0">
                        <span className="text-xl font-bold text-primary">
                            {character.name.charAt(0).toUpperCase()}
                        </span>
                    </div>
                )}

                {/* Name & Actions */}
                <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm text-foreground truncate">
                        {character.name}
                    </h3>
                    {character.description && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                            {character.description}
                        </p>
                    )}
                    {aliases.length > 0 && (
                        <p className="text-[10px] text-muted-foreground/80 line-clamp-1 mt-1">
                            {t('aliases')}: {aliases.join(', ')}
                        </p>
                    )}
                </div>

                {/* Action Buttons */}
                {(onEdit || onDelete) && (
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        {onEdit && (
                            <button
                                onClick={() => onEdit(character.id)}
                                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                title={t('edit')}
                            >
                                <Pencil className="w-3.5 h-3.5" />
                            </button>
                        )}
                        {onDelete && (
                            <button
                                onClick={() => onDelete(character.id)}
                                className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                                title={t('delete')}
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Color Grid - 2x2 layout */}
            <div className="grid grid-cols-2 gap-2">
                <ColorDot color={character.hairColor} label={t('hair')} explicit={meta.hairColor.explicit} />
                <ColorDot color={character.eyeColor} label={t('eyes')} explicit={meta.eyeColor.explicit} />
                <ColorDot color={character.skinTone} label={t('skin')} explicit={meta.skinTone.explicit} />
                {defaultOutfit && (
                    <ColorDot color={defaultOutfit.primary} label={t('outfit')} explicit={meta.outfits.explicit} />
                )}
            </div>

            <SourcesLine sources={character.sources} label={sourcesLabel} />

            {/* Features - collapsed */}
            {character.features && (
                <p className="text-[10px] text-muted-foreground/60 italic mt-2 line-clamp-1">
                    {character.features}
                </p>
            )}
        </div>
    );
}

export default CharacterCard;
