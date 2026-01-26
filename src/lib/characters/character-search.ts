import { createLogger } from '@/lib/utils/logger';
import { getVisionGenAI } from '@/lib/ai/gemini';
import { getFileAsBase64 } from '@/lib/storage';
import { detectMimeType, extractJsonObject, withRetry, withVisionSlot } from '@/lib/ai/character-detection/support';
import { z } from 'zod';
import {
    COLOR_WORDS,
    DEFAULT_COLOR,
    DEFAULT_SKIN_TONE,
    normalizeColorInput,
    normalizeOutfits,
    normalizeProfileInput,
    type NormalizedCharacterProfile,
    type CharacterSource,
} from '@/lib/characters/character-profile';

const logger = createLogger('character-search');

type SourceCharacter = {
    name: string;
    description?: string;
    imageUrl?: string;
    source: string;
    sourceUrl?: string;
    role?: string;
};

type SearchSourceInfo = {
    source: string;
    url?: string;
    note?: string;
};

type SearchOptions = {
    useImageColors?: boolean;
    enableFallbacks?: boolean;
    mediaType?: SearchMediaType;
};

export type OnlineSearchResult = {
    seriesName: string;
    artStyle?: string;
    characters: NormalizedCharacterProfile[];
    sources: SearchSourceInfo[];
};

export type SearchMediaType = 'auto' | 'anime' | 'manga';

type ImageColorAnalysis = {
    hairColor?: string | null;
    eyeColor?: string | null;
    skinTone?: string | null;
    outfits?: Array<{ name?: string | null; primary?: string | null; secondary?: string | null }> | null;
    confidence?: number | null;
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const searchCache = new Map<string, { expiresAt: number; value: OnlineSearchResult }>();
const IMAGE_COLOR_CACHE_TTL_MS = 60 * 60 * 1000;
const IMAGE_ANALYSIS_MODEL = 'gemini-3-flash-preview';
const IMAGE_ANALYSIS_CONFIDENCE = (() => {
    const value = Number(process.env.SEARCH_IMAGE_CONFIDENCE);
    if (Number.isFinite(value) && value > 0) return value;
    return 0.6;
})();
const imageColorCache = new Map<string, { expiresAt: number; value: ImageColorAnalysis }>();

const FALLBACK_MIN_CHARACTERS = 6;
const NAME_MATCH_THRESHOLD = 0.84;
const TITLE_MATCH_THRESHOLD = 0.82;
const UNKNOWN_COLOR_WORDS = ['unknown', 'unspecified', 'not specified', 'n/a'];
const UNKNOWN_COLOR_PATTERN = UNKNOWN_COLOR_WORDS
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))
    .join('|');
const UNKNOWN_COLOR_REGEX = new RegExp(`^(?:${UNKNOWN_COLOR_PATTERN})$`);
const COLOR_WORD_PATTERN = COLOR_WORDS
    .map(word => word
        .split(' ')
        .map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('[-\\s]+'))
    .join('|');

const UNICODE_WORD_REGEX = (() => {
    try {
        return new RegExp('[^\\p{L}\\p{N}\\s]', 'gu');
    } catch {
        return /[^A-Za-z0-9\s]/g;
    }
})();
const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const TITLE_NOISE_TOKENS = new Set([
    'the',
    'a',
    'an',
    'of',
    'and',
    'to',
    'in',
    'on',
    'for',
    'from',
    'season',
    'seasons',
    'part',
    'parts',
    'cour',
    'series',
    'tv',
    'movie',
    'film',
    'ova',
    'oav',
    'ona',
    'special',
    'specials',
    'edition',
    'version',
    'complete',
    'collection',
    'volume',
    'vol',
    'vols',
    'chapter',
    'chapters',
    'arc',
    'anime',
    'manga',
]);
const TITLE_NOISE_PATTERNS = [
    /^s\d+$/,
    /^season\d+$/,
    /^part\d+$/,
    /^cour\d+$/,
    /^vol\d+$/,
    /^volume\d+$/,
];

type ColorOrigin = 'text' | 'image';

function buildSourceNote(role?: string, origin?: ColorOrigin): string | undefined {
    const parts: string[] = [];
    if (role) parts.push(role);
    if (origin === 'text') parts.push('text colors');
    if (origin === 'image') parts.push('image colors');
    return parts.length ? parts.join(' · ') : undefined;
}

function appendSource(
    sources: CharacterSource[] | undefined,
    entry: CharacterSource
): CharacterSource[] {
    const list = sources ? [...sources] : [];
    const key = `${entry.source.toLowerCase()}|${entry.url || ''}`;
    const exists = list.some(source => `${source.source.toLowerCase()}|${source.url || ''}` === key);
    if (!exists) list.push(entry);
    return list;
}

const ImageColorSchema = z.object({
    hairColor: z.string().nullable().optional(),
    eyeColor: z.string().nullable().optional(),
    skinTone: z.string().nullable().optional(),
    outfits: z.array(z.object({
        name: z.string().nullable().optional(),
        primary: z.string().nullable().optional(),
        secondary: z.string().nullable().optional(),
    })).nullable().optional(),
    confidence: z.number().min(0).max(1).nullable().optional(),
});

function getCachedResult(key: string): OnlineSearchResult | null {
    const cached = searchCache.get(key);
    if (!cached) return null;
    if (cached.expiresAt <= Date.now()) {
        searchCache.delete(key);
        return null;
    }
    return cached.value;
}

function setCachedResult(key: string, value: OnlineSearchResult) {
    searchCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function getCachedImageColors(url: string): ImageColorAnalysis | null {
    const cached = imageColorCache.get(url);
    if (!cached) return null;
    if (cached.expiresAt <= Date.now()) {
        imageColorCache.delete(url);
        return null;
    }
    return cached.value;
}

function setCachedImageColors(url: string, value: ImageColorAnalysis) {
    imageColorCache.set(url, { expiresAt: Date.now() + IMAGE_COLOR_CACHE_TTL_MS, value });
}

async function fetchJson<T>(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        if (!response.ok) {
            throw new Error(`Request failed (${response.status})`);
        }
        return await response.json() as T;
    } finally {
        clearTimeout(timeout);
    }
}

function stripHtml(text?: string | null): string | undefined {
    if (!text) return undefined;
    return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripDiacritics(value: string): string {
    if (!value) return '';
    if (typeof value.normalize !== 'function') return value;
    return value.normalize('NFKD').replace(DIACRITICS_REGEX, '');
}

function stripBracketedText(value: string): string {
    return value.replace(/[\(\[][^)\]]*[\)\]]/g, ' ');
}

function normalizeTokens(value: string): string[] {
    if (!value) return [];
    const cleaned = stripDiacritics(stripBracketedText(value))
        .toLowerCase()
        .replace(UNICODE_WORD_REGEX, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return [];
    return cleaned.split(' ').filter(Boolean);
}

function normalizeNameTokens(name: string): string[] {
    return normalizeTokens(name);
}

function normalizeTitleTokens(title: string): string[] {
    const scrubbed = title.replace(/\b(season|part|cour|volume|vol)\s*\d+\b/gi, ' ');
    const tokens = normalizeTokens(scrubbed);
    return tokens.filter(token =>
        !TITLE_NOISE_TOKENS.has(token) &&
        !TITLE_NOISE_PATTERNS.some(pattern => pattern.test(token))
    );
}

function tokenOverlapScore(aTokens: string[], bTokens: string[]): number {
    if (!aTokens.length || !bTokens.length) return 0;
    const aSet = new Set(aTokens);
    const bSet = new Set(bTokens);
    let overlap = 0;
    for (const token of aSet) {
        if (bSet.has(token)) overlap += 1;
    }
    return (2 * overlap) / (aSet.size + bSet.size);
}

function levenshtein(a: string, b: string): number {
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
}

function stringSimilarity(a: string, b: string): number {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const distance = levenshtein(a, b);
    return 1 - distance / Math.max(a.length, b.length, 1);
}

function titleMatchScore(a?: string, b?: string): number {
    if (!a || !b) return 0;
    const tokensA = normalizeTitleTokens(a);
    const tokensB = normalizeTitleTokens(b);
    if (!tokensA.length || !tokensB.length) return 0;
    const textA = tokensA.join(' ');
    const textB = tokensB.join(' ');
    if (textA === textB) return 1;
    const tokenScore = tokenOverlapScore(tokensA, tokensB);
    const textScore = stringSimilarity(textA, textB);
    const containsScore = (textA.includes(textB) || textB.includes(textA))
        ? Math.min(textA.length, textB.length) / Math.max(textA.length, textB.length)
        : 0;
    return Math.max(tokenScore, textScore, containsScore);
}

function buildNameKeys(name: string): string[] {
    const tokens = normalizeNameTokens(name);
    if (!tokens.length) return [];
    const keys = new Set<string>();
    keys.add(tokens.join(' '));
    keys.add([...tokens].sort().join(' '));
    if (tokens.length === 2) {
        keys.add(`${tokens[1]} ${tokens[0]}`);
    }
    const coreTokens = tokens.filter(token => token.length > 1);
    if (coreTokens.length && coreTokens.length !== tokens.length) {
        keys.add(coreTokens.join(' '));
        keys.add([...coreTokens].sort().join(' '));
    }
    return Array.from(keys);
}

function isNameMatch(a: string, b: string): boolean {
    const tokensA = normalizeNameTokens(a);
    const tokensB = normalizeNameTokens(b);
    if (!tokensA.length || !tokensB.length) return false;
    const textA = tokensA.join(' ');
    const textB = tokensB.join(' ');
    if (textA === textB) return true;
    const similarity = Math.max(
        stringSimilarity(textA, textB),
        tokenOverlapScore(tokensA, tokensB)
    );
    if (similarity >= NAME_MATCH_THRESHOLD) return true;

    const [shortTokens, longTokens] = tokensA.length <= tokensB.length
        ? [tokensA, tokensB]
        : [tokensB, tokensA];
    const longSet = new Set(longTokens);
    const containsAll = shortTokens.every(token => longSet.has(token));
    return containsAll && longTokens.length - shortTokens.length <= 2;
}

function findHexNearFeature(base: string, featureRegex: RegExp): string | null {
    const hexRegex = /#(?:[0-9a-f]{3}){1,2}/gi;
    let match: RegExpExecArray | null;
    while ((match = hexRegex.exec(base))) {
        const start = Math.max(0, match.index - 24);
        const end = Math.min(base.length, match.index + match[0].length + 24);
        const window = base.slice(start, end);
        if (featureRegex.test(window)) return match[0];
    }
    return null;
}

function extractColorFromDescription(description: string | undefined, feature: 'hair' | 'eyes' | 'skin'): string | null {
    if (!description) {
        return null;
    }
    const base = description.toLowerCase();
    const featurePattern = feature === 'hair'
        ? 'hair(?:\\s+color)?'
        : feature === 'eyes'
            ? 'eyes?|eye\\s+color'
            : 'skin(?:\\s+tone)?|complexion';
    const featureRegex = new RegExp(`\\b(?:${featurePattern})\\b`);
    const unknownRegex = new RegExp(
        `\\b(?:${featurePattern})\\b[^.]{0,32}\\b(?:${UNKNOWN_COLOR_PATTERN})\\b` +
        `|\\b(?:${UNKNOWN_COLOR_PATTERN})\\b[^.]{0,32}\\b(?:${featurePattern})\\b`
    );

    if (unknownRegex.test(base)) {
        return null;
    }

    const colorRegex = `\\b(${COLOR_WORD_PATTERN})\\b`;
    const patterns = feature === 'hair'
        ? [
            new RegExp(`${colorRegex}\\s+\\b(?:${featurePattern})\\b`),
            new RegExp(`\\b(?:${featurePattern})\\b\\s*(?:is|was|looks|look|appears|seems|are|has|with)\\s+${colorRegex}`),
            new RegExp(`\\b(?:${featurePattern})\\b\\s*[:\\-]\\s*${colorRegex}`),
            new RegExp(`${colorRegex}[-\\s]?haired\\b`),
        ]
        : feature === 'eyes'
            ? [
                new RegExp(`${colorRegex}\\s+\\b(?:${featurePattern})\\b`),
                new RegExp(`\\b(?:${featurePattern})\\b\\s*(?:are|is|look|looks|appear|seem|seems|were|was|has|have|with)\\s+${colorRegex}`),
                new RegExp(`\\b(?:${featurePattern})\\b\\s*[:\\-]\\s*${colorRegex}`),
                new RegExp(`${colorRegex}[-\\s]?eyed\\b`),
            ]
            : [
                new RegExp(`${colorRegex}\\s+\\b(?:${featurePattern})\\b`),
                new RegExp(`\\b(?:${featurePattern})\\b\\s*(?:is|looks|look|appears|seems|was|has|with)\\s+${colorRegex}`),
                new RegExp(`\\b(?:${featurePattern})\\b\\s*[:\\-]\\s*${colorRegex}`),
                new RegExp(`${colorRegex}[-\\s]?skinned\\b`),
            ];

    for (const pattern of patterns) {
        const match = base.match(pattern);
        if (match && match[1]) {
            return normalizeColorInput(match[1], feature === 'skin' ? DEFAULT_SKIN_TONE : DEFAULT_COLOR);
        }
    }

    const hexMatch = findHexNearFeature(base, featureRegex);
    if (hexMatch) {
        return normalizeColorInput(hexMatch, feature === 'skin' ? DEFAULT_SKIN_TONE : DEFAULT_COLOR);
    }

    return null;
}

function isDefaultColor(value: string, fallback: string): boolean {
    return value.toLowerCase() === fallback.toLowerCase();
}

function isDefaultOutfit(outfits: NormalizedCharacterProfile['outfits']): boolean {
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

function needsImageColors(profile: NormalizedCharacterProfile): boolean {
    const meta = profile.colorMeta;
    const hairKnown = meta?.hairColor?.explicit ?? !isDefaultColor(profile.hairColor, DEFAULT_COLOR);
    const eyeKnown = meta?.eyeColor?.explicit ?? !isDefaultColor(profile.eyeColor, DEFAULT_COLOR);
    const skinKnown = meta?.skinTone?.explicit ?? !isDefaultColor(profile.skinTone, DEFAULT_SKIN_TONE);
    const outfitKnown = meta?.outfits?.explicit ?? !isDefaultOutfit(profile.outfits);
    return !hairKnown || !eyeKnown || !skinKnown || !outfitKnown;
}

async function analyzeCharacterImage(imageUrl: string): Promise<ImageColorAnalysis | null> {
    const cached = getCachedImageColors(imageUrl);
    if (cached) return cached;

    try {
        const base64 = await getFileAsBase64(imageUrl);
        const mimeType = detectMimeType(base64);
        const prompt = `Analyze this character image and extract visible color details.

Return ONLY valid JSON:
{
  "hairColor": "#RRGGBB" | null,
  "eyeColor": "#RRGGBB" | null,
  "skinTone": "#RRGGBB" | null,
  "outfits": [
    { "name": "Default", "primary": "#RRGGBB", "secondary": "#RRGGBB" }
  ],
  "confidence": 0.0-1.0
}

Rules:
- Use hex colors sampled from visible pixels.
- If a color is not visible or ambiguous, set it to null.
- Do not invent colors from the background.`;

        const result = await withVisionSlot(() =>
            withRetry(
                () => getVisionGenAI().models.generateContent({
                    model: IMAGE_ANALYSIS_MODEL,
                    contents: [
                        { text: prompt },
                        { inlineData: { data: base64, mimeType } },
                    ],
                }),
                'Character image analysis',
                logger
            )
        );

        const text = result.text || '';
        const jsonStr = extractJsonObject(text);
        const parsed = ImageColorSchema.safeParse(JSON.parse(jsonStr));
        if (!parsed.success) {
            logger.warn('Image color extraction failed validation', parsed.error.issues);
            return null;
        }

        const analysis = parsed.data;
        setCachedImageColors(imageUrl, analysis);
        return analysis;
    } catch (error) {
        logger.warn('Image color analysis failed', error);
        return null;
    }
}

function sanitizeAnalysisColor(value: string | null | undefined): string | null {
    if (!value) return null;
    const normalized = value.toLowerCase().trim();
    if (UNKNOWN_COLOR_REGEX.test(normalized)) return null;
    return value;
}

async function enhanceProfileWithImageColors(
    profile: NormalizedCharacterProfile,
    enabled: boolean
): Promise<NormalizedCharacterProfile> {
    if (!enabled) return profile;
    if (!profile.referenceImageUrl || !needsImageColors(profile)) return profile;

    const analysis = await analyzeCharacterImage(profile.referenceImageUrl);
    if (!analysis) return profile;

    if (analysis.confidence === null || analysis.confidence === undefined) {
        return profile;
    }
    if (analysis.confidence < IMAGE_ANALYSIS_CONFIDENCE) {
        return profile;
    }

    const updated = { ...profile, colorMeta: { ...profile.colorMeta } };
    let usedImageColors = false;
    const hairColor = sanitizeAnalysisColor(analysis.hairColor);
    if (hairColor) {
        updated.hairColor = normalizeColorInput(hairColor, updated.hairColor);
        updated.colorMeta.hairColor = { explicit: true };
        usedImageColors = true;
    }
    const eyeColor = sanitizeAnalysisColor(analysis.eyeColor);
    if (eyeColor) {
        updated.eyeColor = normalizeColorInput(eyeColor, updated.eyeColor);
        updated.colorMeta.eyeColor = { explicit: true };
        usedImageColors = true;
    }
    const skinTone = sanitizeAnalysisColor(analysis.skinTone);
    if (skinTone) {
        updated.skinTone = normalizeColorInput(skinTone, updated.skinTone);
        updated.colorMeta.skinTone = { explicit: true };
        usedImageColors = true;
    }
    if (analysis.outfits && analysis.outfits.length > 0) {
        const normalizedOutfits = normalizeOutfits(analysis.outfits);
        if (!isDefaultOutfit(normalizedOutfits)) {
            updated.outfits = normalizedOutfits;
            updated.colorMeta.outfits = { explicit: true };
            usedImageColors = true;
        }
    }

    if (usedImageColors) {
        updated.sources = appendSource(updated.sources, {
            source: 'Image analysis',
            note: buildSourceNote(undefined, 'image'),
        });
    }

    return updated;
}

function buildProfileFromSource(
    character: SourceCharacter,
    sources?: CharacterSource[]
): NormalizedCharacterProfile | null {
    const description = stripHtml(character.description || '');
    const normalized = normalizeProfileInput({
        name: character.name,
        description,
        hairColor: extractColorFromDescription(description, 'hair'),
        eyeColor: extractColorFromDescription(description, 'eyes'),
        skinTone: extractColorFromDescription(description, 'skin'),
        outfits: [],
        features: character.role || undefined,
        referenceImageUrl: character.imageUrl,
        sources,
    });

    return normalized;
}

function mergeCharacters(
    characters: SourceCharacter[],
    limit: number,
    origin: ColorOrigin = 'text'
): NormalizedCharacterProfile[] {
    const entries: Array<{ character: SourceCharacter; sources: CharacterSource[] }> = [];
    const keyIndex = new Map<string, number[]>();

    const registerKeys = (keys: string[], index: number) => {
        for (const key of keys) {
            const list = keyIndex.get(key);
            if (list) {
                if (!list.includes(index)) list.push(index);
            } else {
                keyIndex.set(key, [index]);
            }
        }
    };

    for (const character of characters) {
        const keys = buildNameKeys(character.name);
        if (!keys.length) continue;
        const nextSource: CharacterSource = {
            source: character.source,
            url: character.sourceUrl,
            note: buildSourceNote(character.role, origin),
        };

        let matchIndex: number | null = null;
        for (const key of keys) {
            const candidates = keyIndex.get(key);
            if (!candidates) continue;
            for (const index of candidates) {
                const existing = entries[index];
                if (isNameMatch(existing.character.name, character.name)) {
                    matchIndex = index;
                    break;
                }
            }
            if (matchIndex !== null) break;
        }

        if (matchIndex === null) {
            const index = entries.length;
            entries.push({ character, sources: [nextSource] });
            registerKeys(keys, index);
            continue;
        }

        const existing = entries[matchIndex];
        const existingDesc = existing.character.description || '';
        const nextDesc = character.description || '';
        if (nextDesc.length > existingDesc.length) {
            existing.character = { ...existing.character, ...character, description: nextDesc || existingDesc };
        }

        const sourceKey = `${nextSource.source.toLowerCase()}|${nextSource.url || ''}`;
        const hasSource = existing.sources.some(
            source => `${source.source.toLowerCase()}|${source.url || ''}` === sourceKey
        );
        if (!hasSource) {
            existing.sources.push(nextSource);
        }

        registerKeys(keys, matchIndex);
    }

    const profiles: NormalizedCharacterProfile[] = [];
    for (const entry of entries) {
        const profile = buildProfileFromSource(entry.character, entry.sources);
        if (profile) profiles.push(profile);
        if (profiles.length >= limit) break;
    }

    return profiles;
}

async function searchAniList(query: string, limit: number, mediaType: SearchMediaType) {
    const endpoint = 'https://graphql.anilist.co';
    const queryDoc = `
        query ($search: String, $type: MediaType) {
          Page(perPage: 1) {
            media(search: $search, type: $type) {
              title { romaji english native }
              format
              genres
              siteUrl
              characters(perPage: ${limit}, sort: [ROLE, RELEVANCE]) {
                edges { role }
                nodes { name { full } description image { large } siteUrl }
              }
            }
          }
        }
    `;

    const run = async (type: 'MANGA' | 'ANIME') => {
        const result = await fetchJson<{ data?: { Page?: { media?: Array<{
            title: { romaji?: string; english?: string; native?: string };
            format?: string;
            genres?: string[];
            siteUrl?: string;
            characters?: { edges?: Array<{ role?: string }>; nodes?: Array<{ name?: { full?: string }; description?: string; image?: { large?: string }; siteUrl?: string }> };
        }> } } }>(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ query: queryDoc, variables: { search: query, type } }),
        });

        const media = result.data?.Page?.media?.[0];
        if (!media) return null;

        const title = media.title.english || media.title.romaji || media.title.native || query;
        const edges = media.characters?.edges || [];
        const nodes = media.characters?.nodes || [];
        const characters = nodes.map((node, index) => ({
            name: node.name?.full || 'Unknown',
            description: stripHtml(node.description || ''),
            imageUrl: node.image?.large,
            source: 'AniList',
            sourceUrl: node.siteUrl,
            role: edges[index]?.role,
        }));

        const artStyle = [media.format, ...(media.genres || [])].filter(Boolean).join(', ');

        return {
            seriesName: title,
            artStyle,
            sourceUrl: media.siteUrl,
            characters,
        };
    };

    const types = mediaType === 'auto'
        ? (['MANGA', 'ANIME'] as const)
        : ([mediaType === 'manga' ? 'MANGA' : 'ANIME'] as const);

    for (const type of types) {
        try {
            const result = await run(type);
            if (result) return result;
        } catch (error) {
            logger.warn(`AniList ${type.toLowerCase()} search failed`, error);
        }
    }

    return null;
}

async function searchJikan(query: string, limit: number, mediaType: SearchMediaType) {
    const animeSearch = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=1`;
    const mangaSearch = `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(query)}&limit=1`;

    const tasks: Array<Promise<{ data?: Array<{ mal_id: number; title: string; url?: string; score?: number }> }>> = [];
    const taskTypes: Array<'anime' | 'manga'> = [];
    if (mediaType === 'auto' || mediaType === 'anime') {
        tasks.push(fetchJson(animeSearch));
        taskTypes.push('anime');
    }
    if (mediaType === 'auto' || mediaType === 'manga') {
        tasks.push(fetchJson(mangaSearch));
        taskTypes.push('manga');
    }

    const results = await Promise.allSettled(tasks);
    const resolved = results.map((result, index) => ({
        type: taskTypes[index],
        data: result.status === 'fulfilled' ? result.value.data?.[0] : undefined,
    }));

    const animeData = resolved.find(entry => entry.type === 'anime')?.data;
    const mangaData = resolved.find(entry => entry.type === 'manga')?.data;

    const pick = (() => {
        if (mediaType === 'anime') return animeData ? { type: 'anime', data: animeData } : null;
        if (mediaType === 'manga') return mangaData ? { type: 'manga', data: mangaData } : null;
        if (animeData && mangaData) {
            return (animeData.score || 0) >= (mangaData.score || 0)
                ? { type: 'anime', data: animeData }
                : { type: 'manga', data: mangaData };
        }
        if (animeData) return { type: 'anime', data: animeData };
        if (mangaData) return { type: 'manga', data: mangaData };
        return null;
    })();

    if (!pick) return null;

    const charactersUrl = `https://api.jikan.moe/v4/${pick.type}/${pick.data.mal_id}/characters`;
    let characters: SourceCharacter[] = [];

    try {
        const characterResult = await fetchJson<{ data?: Array<{ character: { name: string; url?: string; images?: { jpg?: { image_url?: string } } }; role?: string }> }>(charactersUrl);
        characters = (characterResult.data || []).slice(0, limit).map(entry => ({
            name: entry.character.name,
            description: undefined,
            imageUrl: entry.character.images?.jpg?.image_url,
            source: 'MyAnimeList',
            sourceUrl: entry.character.url,
            role: entry.role,
        }));
    } catch (error) {
        logger.warn('Jikan character fetch failed', error);
    }

    return {
        seriesName: pick.data.title,
        artStyle: undefined,
        sourceUrl: pick.data.url,
        characters,
    };
}

async function searchKitsu(query: string, limit: number, mediaType: SearchMediaType) {
    const animeSearch = `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(query)}&page[limit]=1`;
    const mangaSearch = `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(query)}&page[limit]=1`;

    const tasks: Array<Promise<{ data?: Array<{ id: string; attributes: { canonicalTitle?: string; slug?: string } }> }>> = [];
    const taskTypes: Array<'anime' | 'manga'> = [];
    if (mediaType === 'auto' || mediaType === 'anime') {
        tasks.push(fetchJson(animeSearch));
        taskTypes.push('anime');
    }
    if (mediaType === 'auto' || mediaType === 'manga') {
        tasks.push(fetchJson(mangaSearch));
        taskTypes.push('manga');
    }

    const results = await Promise.allSettled(tasks);
    const resolved = results.map((result, index) => ({
        type: taskTypes[index],
        data: result.status === 'fulfilled' ? result.value.data?.[0] : undefined,
    }));

    const animeData = resolved.find(entry => entry.type === 'anime')?.data;
    const mangaData = resolved.find(entry => entry.type === 'manga')?.data;

    const pick = (() => {
        if (mediaType === 'anime') return animeData ? { type: 'anime', data: animeData } : null;
        if (mediaType === 'manga') return mangaData ? { type: 'manga', data: mangaData } : null;
        if (animeData) return { type: 'anime', data: animeData };
        if (mangaData) return { type: 'manga', data: mangaData };
        return null;
    })();
    if (!pick) return null;

    const charactersUrl = `https://kitsu.io/api/edge/${pick.type}/${pick.data.id}/relationships/characters?include=character&page[limit]=${limit}`;
    let characters: SourceCharacter[] = [];
    try {
        const characterResult = await fetchJson<{ included?: Array<{ id: string; attributes: { name?: string; description?: string; image?: { original?: string } } }> }>(charactersUrl);
        characters = (characterResult.included || []).map(entry => ({
            name: entry.attributes.name || 'Unknown',
            description: entry.attributes.description,
            imageUrl: entry.attributes.image?.original,
            source: 'Kitsu',
            role: undefined,
        }));
    } catch (error) {
        logger.warn('Kitsu character fetch failed', error);
    }

    const title = pick.data.attributes.canonicalTitle || pick.data.attributes.slug || query;
    return {
        seriesName: title,
        artStyle: undefined,
        sourceUrl: undefined,
        characters,
    };
}

async function searchFandom(query: string, limit: number, mediaType: SearchMediaType) {
    const searchUrl = `https://community.fandom.com/api/v1/Search/List?query=${encodeURIComponent(query)}&limit=1`;
    try {
        const result = await fetchJson<{ items?: Array<{ title?: string; url?: string }> }>(searchUrl);
        const top = result.items?.[0];
        if (!top?.url) return null;

        const baseUrl = top.url.includes('/wiki/')
            ? top.url.split('/wiki/')[0]
            : top.url;
        const apiBase = `${baseUrl}/api.php`;

        const categoryCandidates = (() => {
            if (mediaType === 'anime') {
                return [
                    'Category:Characters_(anime)',
                    'Category:Characters_(series)',
                    'Category:Characters',
                    'Category:Characters_(manga)',
                ];
            }
            if (mediaType === 'manga') {
                return [
                    'Category:Characters_(manga)',
                    'Category:Characters_(series)',
                    'Category:Characters',
                    'Category:Characters_(anime)',
                ];
            }
            return [
                'Category:Characters_(series)',
                'Category:Characters',
                'Category:Characters_(manga)',
                'Category:Characters_(anime)',
            ];
        })();

        let memberTitles: string[] = [];

        for (const category of categoryCandidates) {
            try {
                const categoryUrl = `${apiBase}?action=query&list=categorymembers&cmtitle=${encodeURIComponent(category)}&cmlimit=${limit}&format=json`;
                const categoryResult = await fetchJson<{ query?: { categorymembers?: Array<{ title?: string }> } }>(categoryUrl);
                const members = categoryResult.query?.categorymembers || [];
                memberTitles = members.map(member => member.title || '').filter(Boolean);
                if (memberTitles.length > 0) break;
            } catch (error) {
                logger.warn('Fandom category fetch failed', error);
            }
        }

        if (memberTitles.length === 0) return null;

        const titles = memberTitles.slice(0, limit);
        const detailsUrl = `${apiBase}?action=query&prop=extracts|pageimages&exintro=1&explaintext=1&piprop=original&titles=${encodeURIComponent(titles.join('|'))}&format=json`;
        const detailsResult = await fetchJson<{ query?: { pages?: Record<string, { title?: string; extract?: string; original?: { source?: string } }> } }>(detailsUrl);
        const pages = Object.values(detailsResult.query?.pages || {});

        const characters: SourceCharacter[] = pages.map(page => {
            const title = page.title || 'Unknown';
            const slug = encodeURIComponent(title.replace(/\s+/g, '_'));
            return {
                name: title,
                description: page.extract,
                imageUrl: page.original?.source,
                source: 'Fandom',
                sourceUrl: `${baseUrl}/wiki/${slug}`,
                role: undefined,
            };
        });

        return {
            seriesName: top.title || query,
            artStyle: undefined,
            sourceUrl: baseUrl,
            characters,
        };
    } catch (error) {
        logger.warn('Fandom search failed', error);
        return null;
    }
}

async function searchWikipedia(query: string) {
    const searchUrl = `https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(query)}&limit=1`;
    try {
        const result = await fetchJson<{ pages?: Array<{ title: string; description?: string; key?: string }> }>(searchUrl);
        const page = result.pages?.[0];
        if (!page) return null;
        return {
            seriesName: page.title,
            description: page.description,
            url: page.key ? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.key)}` : undefined,
        };
    } catch (error) {
        logger.warn('Wikipedia search failed', error);
        return null;
    }
}

export async function searchCharactersOnline(
    query: string,
    maxCharacters: number,
    options: SearchOptions = {}
): Promise<OnlineSearchResult> {
    const useImageColors = options.useImageColors !== false;
    const enableFallbacks = options.enableFallbacks !== false;
    const mediaType = options.mediaType || 'auto';
    const cacheKey = `${query.toLowerCase()}::${maxCharacters}::${useImageColors ? 'img' : 'text'}::${enableFallbacks ? 'fb' : 'no-fb'}::${mediaType}`;
    const cached = getCachedResult(cacheKey);
    if (cached) return cached;

    const [aniList, kitsu, wiki] = await Promise.all([
        searchAniList(query, maxCharacters, mediaType).catch(() => null),
        searchKitsu(query, maxCharacters, mediaType).catch(() => null),
        searchWikipedia(query).catch(() => null),
    ]);

    const sources: SearchSourceInfo[] = [];
    const allCharacters: SourceCharacter[] = [];
    let primarySeries = aniList?.seriesName || kitsu?.seriesName || null;

    const isTitleAligned = (candidate?: string) => {
        if (!candidate) return false;
        if (!primarySeries) return true;
        if (candidate === primarySeries) return true;
        return titleMatchScore(primarySeries, candidate) >= TITLE_MATCH_THRESHOLD;
    };

    const addSourceResult = (
        source: string,
        url: string | undefined,
        note: string | undefined,
        result?: { seriesName: string; characters: SourceCharacter[] }
    ) => {
        if (!result?.seriesName) return false;
        if (!primarySeries) primarySeries = result.seriesName;
        if (!isTitleAligned(result.seriesName)) return false;
        sources.push({ source, url, note });
        if (result.characters?.length) {
            allCharacters.push(...result.characters);
        }
        return true;
    };

    if (aniList) {
        addSourceResult('AniList', aniList.sourceUrl, 'Primary character descriptions', aniList);
    }

    if (kitsu) {
        addSourceResult('Kitsu', kitsu.sourceUrl, 'Kitsu character roster', kitsu);
    }

    const shouldUseFallbacks = enableFallbacks &&
        allCharacters.length < Math.min(maxCharacters, FALLBACK_MIN_CHARACTERS);

    const [jikan, fandom] = shouldUseFallbacks
        ? await Promise.all([
            searchJikan(query, maxCharacters, mediaType).catch(() => null),
            searchFandom(query, maxCharacters, mediaType).catch(() => null),
        ])
        : [null, null];

    if (jikan) {
        addSourceResult('MyAnimeList', jikan.sourceUrl, 'Fallback character roster', jikan);
    }

    if (fandom) {
        addSourceResult('Fandom', fandom.sourceUrl, 'Community wiki roster', fandom);
    }

    if (wiki) {
        const aligned = isTitleAligned(wiki.seriesName);
        if (aligned) {
            sources.push({ source: 'Wikipedia', url: wiki.url, note: wiki.description });
            if (!primarySeries) primarySeries = wiki.seriesName;
        }
    }

    const seriesName = primarySeries || wiki?.seriesName || query;
    const artStyle = aniList?.artStyle || undefined;

    const baseProfiles = mergeCharacters(allCharacters, maxCharacters, 'text');
    const characters = useImageColors
        ? await Promise.all(
            baseProfiles.map(profile => enhanceProfileWithImageColors(profile, true))
        )
        : baseProfiles;

    const result: OnlineSearchResult = {
        seriesName,
        artStyle,
        characters,
        sources,
    };

    setCachedResult(cacheKey, result);
    return result;
}
