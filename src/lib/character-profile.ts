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

export const CharacterInputSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().nullable().optional(),
    hairColor: z.string().nullable().optional(),
    eyeColor: z.string().nullable().optional(),
    skinTone: z.string().nullable().optional(),
    outfits: z.unknown().optional(),
    features: z.union([z.string(), z.array(z.string())]).nullable().optional(),
    referenceImageUrl: z.string().url().nullable().optional(),
    sources: z.array(SourceSchema).optional(),
});

export type CharacterSource = z.infer<typeof SourceSchema>;

export type NormalizedCharacterProfile = {
    name: string;
    description?: string | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Array<{ name: string; primary: string; secondary?: string }>;
    features?: string | null;
    referenceImageUrl?: string | null;
    sources?: CharacterSource[];
};

export type RawCharacterInput = {
    name?: string;
    description?: string | null;
    hairColor?: string | null;
    eyeColor?: string | null;
    skinTone?: string | null;
    outfits?: unknown;
    features?: string | string[] | null;
    referenceImageUrl?: string | null;
    sources?: CharacterSource[];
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

export function normalizeProfileInput(input: RawCharacterInput): NormalizedCharacterProfile | null {
    const name = normalizeString(input.name, 100);
    if (!name) return null;

    const description = normalizeString(input.description, 200);
    const featuresRaw = input.features;
    const features = Array.isArray(featuresRaw)
        ? featuresRaw.filter(item => typeof item === 'string').join('. ')
        : normalizeString(featuresRaw, 200);

    return {
        name,
        description: description || null,
        hairColor: normalizeColorInput(input.hairColor, DEFAULT_COLOR),
        eyeColor: normalizeColorInput(input.eyeColor, DEFAULT_COLOR),
        skinTone: normalizeColorInput(input.skinTone, DEFAULT_SKIN_TONE),
        outfits: normalizeOutfits(input.outfits),
        features: features || null,
        referenceImageUrl: input.referenceImageUrl || null,
        sources: normalizeSources(input.sources),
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

    const normalized = normalizeProfileInput(merged);

    return normalized || existing;
}
