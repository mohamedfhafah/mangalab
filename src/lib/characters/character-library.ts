import { deriveColorMetaFromValues, type ColorMeta } from '@/lib/characters/character-profile';

export type LibraryEntry = {
    id: string;
    userId: string;
    name: string;
    description?: string | null;
    aliases?: string[] | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Array<{ name?: string | null; primary?: string | null; secondary?: string | null }>;
    features?: string | null;
    referenceImageUrl?: string | null;
    sources?: Array<{ source: string; url?: string | null; note?: string | null }> | null;
    colorMeta?: ColorMeta | null;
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

const mergeAliases = (
    primary: LibraryEntry['aliases'],
    incoming: LibraryEntry['aliases'],
    canonicalName: string
) => {
    const list = new Map<string, string>();
    const canonicalKey = canonicalName.toLowerCase();

    const add = (alias?: string | null) => {
        if (!alias) return;
        const trimmed = alias.trim();
        if (!trimmed) return;
        const key = trimmed.toLowerCase();
        if (key === canonicalKey || list.has(key)) return;
        list.set(key, trimmed);
    };

    (primary || []).forEach(add);
    (incoming || []).forEach(add);

    return list.size ? Array.from(list.values()) : undefined;
};

export const scoreLibraryEntry = (entry: LibraryEntry) => {
    const meta = deriveColorMetaFromValues(entry);
    let score = 0;
    if (entry.description && entry.description.length > 40) score += 2;
    else if (entry.description && entry.description.length > 10) score += 1;
    if (entry.features) score += 1;
    if (entry.referenceImageUrl) score += 1;
    if (meta.hairColor.explicit) score += 1;
    if (meta.eyeColor.explicit) score += 1;
    if (meta.skinTone.explicit) score += 1;
    if (meta.outfits.explicit) score += 1;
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
    let mergedMeta = deriveColorMetaFromValues(merged);

    for (const entry of others) {
        const entryMeta = deriveColorMetaFromValues(entry);

        if (!merged.description || (entry.description && entry.description.length > merged.description.length)) {
            merged = { ...merged, description: entry.description };
        }
        if (!merged.features && entry.features) {
            merged = { ...merged, features: entry.features };
        }
        if (!merged.referenceImageUrl && entry.referenceImageUrl) {
            merged = { ...merged, referenceImageUrl: entry.referenceImageUrl };
        }
        if (!mergedMeta.hairColor.explicit && entryMeta.hairColor.explicit) {
            merged = { ...merged, hairColor: entry.hairColor };
            mergedMeta = { ...mergedMeta, hairColor: { explicit: true } };
        }
        if (!mergedMeta.eyeColor.explicit && entryMeta.eyeColor.explicit) {
            merged = { ...merged, eyeColor: entry.eyeColor };
            mergedMeta = { ...mergedMeta, eyeColor: { explicit: true } };
        }
        if (!mergedMeta.skinTone.explicit && entryMeta.skinTone.explicit) {
            merged = { ...merged, skinTone: entry.skinTone };
            mergedMeta = { ...mergedMeta, skinTone: { explicit: true } };
        }
        if (!mergedMeta.outfits.explicit && entryMeta.outfits.explicit) {
            merged = { ...merged, outfits: entry.outfits };
            mergedMeta = { ...mergedMeta, outfits: { explicit: true } };
        }

        const mergedSources = mergeSources(merged.sources, entry.sources);
        if (mergedSources) {
            merged = { ...merged, sources: mergedSources };
        }

        const mergedAliases = mergeAliases(merged.aliases, entry.aliases, merged.name);
        if (mergedAliases) {
            merged = { ...merged, aliases: mergedAliases };
        }
    }

    return { ...merged, colorMeta: mergedMeta };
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
