import { DEFAULT_COLOR, DEFAULT_SKIN_TONE } from '@/lib/characters/character-profile';

export type LibraryEntry = {
    id: string;
    userId: string;
    name: string;
    description?: string | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Array<{ name?: string | null; primary?: string | null; secondary?: string | null }>;
    features?: string | null;
    referenceImageUrl?: string | null;
    sources?: Array<{ source: string; url?: string | null; note?: string | null }> | null;
    createdAt?: Date;
};

export type DuplicateGroup = {
    primary: LibraryEntry;
    candidates: LibraryEntry[];
    reason: string;
};

const NAME_SIMILARITY_THRESHOLD = 0.88;
const NAME_CONTAINS_THRESHOLD = 0.72;

const UNICODE_WORD_REGEX = (() => {
    try {
        return new RegExp('[^\\p{L}\\p{N}\\s]', 'gu');
    } catch {
        return /[^A-Za-z0-9\s]/g;
    }
})();

const normalizeName = (name: unknown) => {
    if (typeof name !== 'string') return '';
    return name
        .toLowerCase()
        .replace(UNICODE_WORD_REGEX, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

const isDefaultColor = (color: string, fallback: string) =>
    color.toLowerCase() === fallback.toLowerCase();

const isDefaultOutfit = (outfits: LibraryEntry['outfits']) => {
    if (!Array.isArray(outfits) || outfits.length === 0) return true;
    if (outfits.length === 1) {
        const outfit = outfits[0] || {};
        const name = (outfit.name || 'default').toString().toLowerCase();
        const primary = (outfit.primary || DEFAULT_COLOR).toString();
        const secondary = (outfit.secondary || '').toString();
        return name === 'default' &&
            isDefaultColor(primary, DEFAULT_COLOR) &&
            (!secondary || isDefaultColor(secondary, DEFAULT_COLOR));
    }
    return outfits.every((outfit) => {
        const primary = (outfit?.primary || DEFAULT_COLOR).toString();
        const secondary = (outfit?.secondary || '').toString();
        return isDefaultColor(primary, DEFAULT_COLOR) &&
            (!secondary || isDefaultColor(secondary, DEFAULT_COLOR));
    });
};

const levenshtein = (a: string, b: string) => {
    const rows = a.length + 1;
    const cols = b.length + 1;
    const matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    for (let i = 0; i < rows; i += 1) matrix[i][0] = i;
    for (let j = 0; j < cols; j += 1) matrix[0][j] = j;

    for (let i = 1; i < rows; i += 1) {
        for (let j = 1; j < cols; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            matrix[i][j] = Math.min(
                matrix[i - 1][j] + 1,
                matrix[i][j - 1] + 1,
                matrix[i - 1][j - 1] + cost
            );
        }
    }

    return matrix[rows - 1][cols - 1];
};

const nameSimilarity = (a: string, b: string) => {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const distance = levenshtein(a, b);
    return 1 - distance / Math.max(a.length, b.length, 1);
};

const mergeSources = (
    primary: LibraryEntry['sources'],
    incoming: LibraryEntry['sources']
) => {
    const merged: Array<{ source: string; url?: string | null; note?: string | null }> = [];
    const seen = new Set<string>();

    const add = (entry?: { source: string; url?: string | null; note?: string | null } | null) => {
        if (!entry?.source) return;
        const key = `${entry.source.toLowerCase()}|${entry.url || ''}`;
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(entry);
    };

    (primary || []).forEach(add);
    (incoming || []).forEach(add);

    return merged.length ? merged : undefined;
};

export const scoreLibraryEntry = (entry: LibraryEntry) => {
    let score = 0;
    if (entry.description && entry.description.length > 40) score += 2;
    else if (entry.description && entry.description.length > 10) score += 1;
    if (entry.features) score += 1;
    if (entry.referenceImageUrl) score += 1;
    if (!isDefaultColor(entry.hairColor, DEFAULT_COLOR)) score += 1;
    if (!isDefaultColor(entry.eyeColor, DEFAULT_COLOR)) score += 1;
    if (!isDefaultColor(entry.skinTone, DEFAULT_SKIN_TONE)) score += 1;
    if (!isDefaultOutfit(entry.outfits)) score += 1;
    if (entry.sources && entry.sources.length > 0) score += 1;
    return score;
};

const shouldGroup = (a: LibraryEntry, b: LibraryEntry): { match: boolean; reason: string } => {
    const nameA = normalizeName(a.name);
    const nameB = normalizeName(b.name);
    if (!nameA || !nameB) return { match: false, reason: '' };

    if (a.referenceImageUrl && b.referenceImageUrl && a.referenceImageUrl === b.referenceImageUrl) {
        return { match: true, reason: 'image' };
    }

    const similarity = nameSimilarity(nameA, nameB);
    if (similarity >= NAME_SIMILARITY_THRESHOLD) {
        return { match: true, reason: 'name' };
    }

    if ((nameA.includes(nameB) || nameB.includes(nameA)) && similarity >= NAME_CONTAINS_THRESHOLD) {
        return { match: true, reason: 'alias' };
    }

    return { match: false, reason: '' };
};

export const findDuplicateGroups = (entries: LibraryEntry[]): DuplicateGroup[] => {
    if (entries.length < 2) return [];
    const parent = entries.map((_, i) => i);
    const reasonMap = new Map<string, string>();

    const find = (i: number): number => {
        if (parent[i] !== i) parent[i] = find(parent[i]);
        return parent[i];
    };

    const union = (i: number, j: number, reason: string) => {
        const rootA = find(i);
        const rootB = find(j);
        if (rootA === rootB) return;
        parent[rootB] = rootA;
        reasonMap.set(`${rootA}-${rootB}`, reason);
    };

    for (let i = 0; i < entries.length; i += 1) {
        for (let j = i + 1; j < entries.length; j += 1) {
            const result = shouldGroup(entries[i], entries[j]);
            if (result.match) {
                union(i, j, result.reason);
            }
        }
    }

    const groups = new Map<number, LibraryEntry[]>();
    for (let i = 0; i < entries.length; i += 1) {
        const root = find(i);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root)!.push(entries[i]);
    }

    const duplicates: DuplicateGroup[] = [];
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        const sorted = [...group].sort((a, b) => scoreLibraryEntry(b) - scoreLibraryEntry(a));
        const [primary, ...candidates] = sorted;
        duplicates.push({
            primary,
            candidates,
            reason: 'potential-duplicate',
        });
    }

    return duplicates;
};

export const mergeLibraryEntries = (primary: LibraryEntry, others: LibraryEntry[]) => {
    let merged = { ...primary };

    for (const entry of others) {
        if (!merged.description || (entry.description && entry.description.length > merged.description.length)) {
            merged = { ...merged, description: entry.description };
        }
        if (!merged.features && entry.features) {
            merged = { ...merged, features: entry.features };
        }
        if (!merged.referenceImageUrl && entry.referenceImageUrl) {
            merged = { ...merged, referenceImageUrl: entry.referenceImageUrl };
        }
        if (isDefaultColor(merged.hairColor, DEFAULT_COLOR) && !isDefaultColor(entry.hairColor, DEFAULT_COLOR)) {
            merged = { ...merged, hairColor: entry.hairColor };
        }
        if (isDefaultColor(merged.eyeColor, DEFAULT_COLOR) && !isDefaultColor(entry.eyeColor, DEFAULT_COLOR)) {
            merged = { ...merged, eyeColor: entry.eyeColor };
        }
        if (isDefaultColor(merged.skinTone, DEFAULT_SKIN_TONE) && !isDefaultColor(entry.skinTone, DEFAULT_SKIN_TONE)) {
            merged = { ...merged, skinTone: entry.skinTone };
        }
        if (isDefaultOutfit(merged.outfits) && !isDefaultOutfit(entry.outfits)) {
            merged = { ...merged, outfits: entry.outfits };
        }

        const mergedSources = mergeSources(merged.sources, entry.sources);
        if (mergedSources) {
            merged = { ...merged, sources: mergedSources };
        }
    }

    return merged;
};

export const findDuplicatesForEntry = (entry: LibraryEntry, entries: LibraryEntry[]) => {
    const duplicates: LibraryEntry[] = [];
    for (const candidate of entries) {
        if (candidate.id === entry.id) continue;
        const result = shouldGroup(entry, candidate);
        if (result.match) {
            duplicates.push(candidate);
        }
    }
    return duplicates;
};
