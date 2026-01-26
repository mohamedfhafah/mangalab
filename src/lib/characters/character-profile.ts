import { z } from 'zod';

export const DEFAULT_COLOR = '#808080';
export const DEFAULT_SKIN_TONE = '#FDE68A';

const COLOR_NAME_TO_HEX: Record<string, string> = {
    'white': '#FFFFFF', 'black': '#000000', 'red': '#FF0000', 'green': '#00FF00',
    'blue': '#0000FF', 'yellow': '#FFFF00', 'cyan': '#00FFFF', 'magenta': '#FF00FF',
    'orange': '#FFA500', 'purple': '#800080', 'pink': '#FFC0CB', 'brown': '#8B4513',
    'gray': '#808080', 'grey': '#808080', 'gold': '#FFD700', 'silver': '#C0C0C0',
    'fair': '#FFE4C4', 'pale': '#FFF5EE', 'light': '#FFDAB9', 'medium': '#D2B48C',
    'olive': '#808000', 'tan': '#D2B48C', 'dark': '#8B4513', 'deep': '#654321',
    'blonde': '#F5DEB3', 'brunette': '#3D2314', 'auburn': '#A52A2A', 'ginger': '#B06500',
    'platinum': '#E5E4E2', 'lavender': '#E6E6FA', 'teal': '#008080',
    'light pink': '#FFB6C1', 'dark blue': '#00008B', 'sky blue': '#87CEEB',
    'navy': '#000080', 'navy blue': '#000080', 'royal blue': '#4169E1',
    'forest green': '#228B22', 'lime green': '#32CD32', 'dark green': '#006400',
    'crimson': '#DC143C', 'scarlet': '#FF2400', 'maroon': '#800000',
    'violet': '#EE82EE', 'indigo': '#4B0082', 'fuchsia': '#FF00FF',
    'coral': '#FF7F50', 'salmon': '#FA8072', 'peach': '#FFDAB9',
    'yellow-gold': '#FFD700', 'amber': '#FFBF00', 'golden': '#FFD700',
    'chocolate': '#D2691E', 'coffee': '#6F4E37', 'chestnut': '#954535',
    'cream': '#FFFDD0', 'ivory': '#FFFFF0', 'beige': '#F5F5DC',
};

export const COLOR_WORDS = Object.keys(COLOR_NAME_TO_HEX).sort((a, b) => b.length - a.length);

const SourceSchema = z.object({
    source: z.string().min(1).max(100),
    url: z.string().url().nullable().optional(),
    note: z.string().max(200).nullable().optional(),
});

const ColorFieldMetaSchema = z.object({
    explicit: z.boolean(),
});

const ColorMetaSchema = z.object({
    hairColor: ColorFieldMetaSchema.optional(),
    eyeColor: ColorFieldMetaSchema.optional(),
    skinTone: ColorFieldMetaSchema.optional(),
    outfits: ColorFieldMetaSchema.optional(),
});

export const CharacterInputSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().nullable().optional(),
    aliases: z.union([z.string(), z.array(z.string())]).nullable().optional(),
    hairColor: z.string().nullable().optional(),
    eyeColor: z.string().nullable().optional(),
    skinTone: z.string().nullable().optional(),
    outfits: z.unknown().optional(),
    features: z.union([z.string(), z.array(z.string())]).nullable().optional(),
    referenceImageUrl: z.string().url().nullable().optional(),
    sources: z.array(SourceSchema).optional(),
    colorMeta: ColorMetaSchema.nullable().optional(),
});

export type CharacterSource = z.infer<typeof SourceSchema>;

export type ColorFieldMeta = z.infer<typeof ColorFieldMetaSchema>;

export type ColorMeta = {
    hairColor: ColorFieldMeta;
    eyeColor: ColorFieldMeta;
    skinTone: ColorFieldMeta;
    outfits: ColorFieldMeta;
};

export type NormalizedCharacterProfile = {
    name: string;
    description?: string | null;
    aliases: string[];
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Array<{ name: string; primary: string; secondary?: string }>;
    features?: string | null;
    referenceImageUrl?: string | null;
    sources?: CharacterSource[];
    colorMeta: ColorMeta;
};

export type RawCharacterInput = {
    name?: string;
    description?: string | null;
    aliases?: string | string[] | null;
    hairColor?: string | null;
    eyeColor?: string | null;
    skinTone?: string | null;
    outfits?: unknown;
    features?: string | string[] | null;
    referenceImageUrl?: string | null;
    sources?: CharacterSource[];
    colorMeta?: Partial<ColorMeta> | null;
};

function normalizeString(value: unknown, maxLength: number): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    return trimmed.slice(0, maxLength);
}

function normalizeSources(raw: unknown): CharacterSource[] | undefined {
    if (!Array.isArray(raw)) return undefined;

    const seen = new Set<string>();
    const normalized: CharacterSource[] = [];

    for (const entry of raw) {
        if (!entry || typeof entry !== 'object') continue;
        const source = normalizeString((entry as { source?: unknown }).source, 100);
        if (!source) continue;
        const url = normalizeString((entry as { url?: unknown }).url, 200);
        const note = normalizeString((entry as { note?: unknown }).note, 200);
        const key = `${source.toLowerCase()}|${url || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        normalized.push({
            source,
            url: url || null,
            note: note || null,
        });
    }

    return normalized.length ? normalized : undefined;
}

function normalizeAliases(raw: unknown, canonicalName: string): string[] | undefined {
    if (raw === null || raw === undefined) return undefined;

    const base = typeof raw === 'string'
        ? raw.split(/[,\n;]+/)
        : Array.isArray(raw) ? raw : [];

    const normalized = base
        .map(value => normalizeString(value, 100))
        .filter((value): value is string => Boolean(value));

    if (!normalized.length) return [];

    const canonicalKey = canonicalName.toLowerCase();
    const seen = new Set<string>();
    const aliases: string[] = [];

    for (const alias of normalized) {
        const key = alias.toLowerCase();
        if (key === canonicalKey || seen.has(key)) continue;
        seen.add(key);
        aliases.push(alias);
        if (aliases.length >= 10) break;
    }

    return aliases;
}

function normalizeColorMeta(raw: unknown): Partial<ColorMeta> | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const parsed = ColorMetaSchema.safeParse(raw);
    if (!parsed.success) return undefined;
    return parsed.data;
}

function hasValue(raw: unknown): boolean {
    if (raw === null || raw === undefined) return false;
    if (typeof raw === 'string') return raw.trim().length > 0;
    if (Array.isArray(raw)) return raw.length > 0;
    return true;
}

function resolveExplicitFromInput(
    raw: unknown,
    meta?: ColorFieldMeta
): boolean {
    if (meta && typeof meta.explicit === 'boolean') return meta.explicit;
    return hasValue(raw);
}

function expandShortHex(hex: string): string {
    const normalized = hex.replace('#', '');
    if (normalized.length !== 3) return `#${normalized}`;
    return `#${normalized.split('').map(c => `${c}${c}`).join('')}`;
}

export function normalizeColorInput(input: unknown, fallback: string): string {
    const text = normalizeString(input, 50);
    if (!text) return fallback;

    const trimmed = text.toLowerCase();
    if (/^#[0-9a-f]{6}$/i.test(text)) return text;
    if (/^#[0-9a-f]{3}$/i.test(text)) return expandShortHex(text);

    if (COLOR_NAME_TO_HEX[trimmed]) return COLOR_NAME_TO_HEX[trimmed];

    for (const [name, hex] of Object.entries(COLOR_NAME_TO_HEX)) {
        if (trimmed.includes(name)) return hex;
    }

    return fallback;
}

function isDefaultColor(value: string, fallback: string): boolean {
    return value.toLowerCase() === fallback.toLowerCase();
}

function isDefaultOutfit(outfits: Array<{ name: string; primary: string; secondary?: string }>): boolean {
    if (!outfits.length) return true;
    if (outfits.length === 1) {
        const outfit = outfits[0];
        const defaultName = (outfit.name || '').toLowerCase() === 'default';
        const defaultPrimary = isDefaultColor(outfit.primary, DEFAULT_COLOR);
        const defaultSecondary = !outfit.secondary || isDefaultColor(outfit.secondary, DEFAULT_COLOR);
        return defaultName && defaultPrimary && defaultSecondary;
    }
    return outfits.every(outfit =>
        isDefaultColor(outfit.primary, DEFAULT_COLOR) &&
        (!outfit.secondary || isDefaultColor(outfit.secondary, DEFAULT_COLOR))
    );
}

export function normalizeOutfits(raw: unknown): Array<{ name: string; primary: string; secondary?: string }> {
    const fallback = [{ name: 'Default', primary: DEFAULT_COLOR }];
    if (!raw) return fallback;

    if (Array.isArray(raw)) {
        const normalized = raw.map((item, index) => {
            if (typeof item === 'string') {
                return {
                    name: normalizeString(item, 50) || `Outfit ${index + 1}`,
                    primary: DEFAULT_COLOR,
                };
            }
            if (typeof item === 'object' && item) {
                const outfit = item as { name?: unknown; primary?: unknown; secondary?: unknown };
                return {
                    name: normalizeString(outfit.name, 50) || `Outfit ${index + 1}`,
                    primary: normalizeColorInput(outfit.primary, DEFAULT_COLOR),
                    secondary: normalizeColorInput(outfit.secondary, '') || undefined,
                };
            }
            return {
                name: `Outfit ${index + 1}`,
                primary: DEFAULT_COLOR,
            };
        }).filter(Boolean);

        return normalized.length > 0 ? normalized : fallback;
    }

    if (typeof raw === 'string') {
        return [{ name: normalizeString(raw, 50) || 'Default', primary: DEFAULT_COLOR }];
    }

    return fallback;
}

export function deriveColorMetaFromValues(input: {
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits?: unknown;
    colorMeta?: unknown;
}): ColorMeta {
    const meta = normalizeColorMeta(input.colorMeta);
    const normalizedOutfits = normalizeOutfits(input.outfits);

    return {
        hairColor: { explicit: meta?.hairColor?.explicit ?? !isDefaultColor(input.hairColor, DEFAULT_COLOR) },
        eyeColor: { explicit: meta?.eyeColor?.explicit ?? !isDefaultColor(input.eyeColor, DEFAULT_COLOR) },
        skinTone: { explicit: meta?.skinTone?.explicit ?? !isDefaultColor(input.skinTone, DEFAULT_SKIN_TONE) },
        outfits: { explicit: meta?.outfits?.explicit ?? !isDefaultOutfit(normalizedOutfits) },
    };
}

export function normalizeProfileInput(input: RawCharacterInput): NormalizedCharacterProfile | null {
    const name = normalizeString(input.name, 100);
    if (!name) return null;

    const description = normalizeString(input.description, 200);
    const featuresRaw = input.features;
    const features = Array.isArray(featuresRaw)
        ? featuresRaw.filter(item => typeof item === 'string').join('. ')
        : normalizeString(featuresRaw, 200);
    const meta = normalizeColorMeta(input.colorMeta);
    const outfits = normalizeOutfits(input.outfits);
    const aliases = normalizeAliases(input.aliases, name) ?? [];

    return {
        name,
        description: description || null,
        aliases,
        hairColor: normalizeColorInput(input.hairColor, DEFAULT_COLOR),
        eyeColor: normalizeColorInput(input.eyeColor, DEFAULT_COLOR),
        skinTone: normalizeColorInput(input.skinTone, DEFAULT_SKIN_TONE),
        outfits,
        features: features || null,
        referenceImageUrl: input.referenceImageUrl || null,
        sources: normalizeSources(input.sources),
        colorMeta: {
            hairColor: { explicit: resolveExplicitFromInput(input.hairColor, meta?.hairColor) },
            eyeColor: { explicit: resolveExplicitFromInput(input.eyeColor, meta?.eyeColor) },
            skinTone: { explicit: resolveExplicitFromInput(input.skinTone, meta?.skinTone) },
            outfits: { explicit: resolveExplicitFromInput(input.outfits, meta?.outfits) },
        },
    };
}

export function normalizeProfileUpdate(
    existing: NormalizedCharacterProfile,
    input: RawCharacterInput
): NormalizedCharacterProfile {
    const merged: Partial<NormalizedCharacterProfile> = { ...existing };
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            (merged as Record<string, unknown>)[key] = value;
        }
    }
    if (input.outfits === undefined) {
        merged.outfits = existing.outfits;
    }
    const mergedMeta = normalizeColorMeta(input.colorMeta);
    const baseMeta = existing.colorMeta || deriveColorMetaFromValues(existing);

    merged.colorMeta = {
        hairColor: { explicit: mergedMeta?.hairColor?.explicit ?? (input.hairColor !== undefined ? resolveExplicitFromInput(input.hairColor) : baseMeta.hairColor.explicit) },
        eyeColor: { explicit: mergedMeta?.eyeColor?.explicit ?? (input.eyeColor !== undefined ? resolveExplicitFromInput(input.eyeColor) : baseMeta.eyeColor.explicit) },
        skinTone: { explicit: mergedMeta?.skinTone?.explicit ?? (input.skinTone !== undefined ? resolveExplicitFromInput(input.skinTone) : baseMeta.skinTone.explicit) },
        outfits: { explicit: mergedMeta?.outfits?.explicit ?? (input.outfits !== undefined ? resolveExplicitFromInput(input.outfits) : baseMeta.outfits.explicit) },
    };

    const normalized = normalizeProfileInput(merged);

    return normalized || existing;
}
