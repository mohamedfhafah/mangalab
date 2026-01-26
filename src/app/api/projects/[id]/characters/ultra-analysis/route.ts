import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { getTextGenAI, getVisionGenAI } from '@/lib/ai/gemini';
import { withRateLimit } from '@/lib/security/rate-limit';
import { getFileAsBase64 } from '@/lib/storage';
import {
    CharacterInputSchema,
    deriveColorMetaFromValues,
    normalizeProfileInput,
    type NormalizedCharacterProfile,
} from '@/lib/characters/character-profile';
import { detectMimeType, extractJsonObject, withRetry, withVisionSlot } from '@/lib/ai/character-detection/support';
import { requireProject, requireSession } from '@/lib/api/guards';
import { ULTRA_ANALYSIS_CREDITS } from '@/lib/billing/pricing';
import { searchCharactersOnline, type SearchMediaType } from '@/lib/characters/character-search';

const logger = createLogger('character-ultra-analysis');

const CharacterEnvelopeSchema = z.object({
    characters: z.array(CharacterInputSchema).optional(),
    artStyle: z.string().optional(),
});
const MergeSchema = z.object({
    characters: z.array(
        CharacterInputSchema.extend({ confidence: z.number().min(0).max(1).optional() })
    ).optional(),
    artStyle: z.string().optional(),
});
type MergeCharacter = NonNullable<z.infer<typeof MergeSchema>['characters']>[number];
type MergeEntry = { raw: MergeCharacter; normalized: NormalizedCharacterProfile | null; confidence?: number };

type ProjectWithReferences = Prisma.ProjectGetPayload<{
    include: {
        pages: { take: 5; orderBy: { pageNumber: 'asc' } };
        references: { include: { extractedCharacters: true } };
    };
}>;

const UNKNOWN_COLOR_REGEX = /^(?:unknown|unspecified|not specified|n\/a|na|none|null)$/i;
const MAX_MERGE_CHARACTERS = 40;
const MAX_TEXT_CHARACTERS = 12;
const MAX_REFERENCE_CHARACTERS = 20;
const MAX_PAGE_CHARACTERS = 12;

const sanitizePromptInput = (value: unknown, maxLength: number): string => {
    if (typeof value !== 'string') return '';
    return value.replace(/[\x00-\x1F\x7F`]/g, '').trim().slice(0, maxLength);
};

const normalizeUnknownColors = <T extends Record<string, unknown>>(input: T): T => {
    const next = { ...input } as Record<string, unknown>;
    for (const key of ['hairColor', 'eyeColor', 'skinTone']) {
        const value = next[key];
        if (typeof value === 'string' && UNKNOWN_COLOR_REGEX.test(value.trim())) {
            next[key] = null;
        }
    }

    if (Array.isArray(next.outfits)) {
        const cleaned: Record<string, unknown>[] = [];
        let sawUnknown = false;

        for (const item of next.outfits) {
            if (!item || typeof item !== 'object') continue;
            const outfit = { ...(item as Record<string, unknown>) };
            let hasPrimary = false;

            const primary = outfit.primary;
            if (typeof primary === 'string') {
                const trimmed = primary.trim();
                if (!trimmed || UNKNOWN_COLOR_REGEX.test(trimmed)) {
                    sawUnknown = true;
                    outfit.primary = null;
                } else {
                    hasPrimary = true;
                }
            } else if (primary === null) {
                sawUnknown = true;
                outfit.primary = null;
            } else if (primary !== undefined) {
                sawUnknown = true;
                outfit.primary = null;
            }

            const secondary = outfit.secondary;
            if (typeof secondary === 'string') {
                const trimmed = secondary.trim();
                if (!trimmed || UNKNOWN_COLOR_REGEX.test(trimmed)) {
                    sawUnknown = true;
                    outfit.secondary = null;
                }
            } else if (secondary === null) {
                sawUnknown = true;
                outfit.secondary = null;
            } else if (secondary !== undefined) {
                sawUnknown = true;
                outfit.secondary = null;
            }

            if (hasPrimary) {
                cleaned.push(outfit);
            }
        }

        if (cleaned.length) {
            next.outfits = cleaned;
        } else if (sawUnknown) {
            next.outfits = null;
        }
    }

    return next as T;
};

const buildMergeCandidate = (profile: NormalizedCharacterProfile): Record<string, unknown> => ({
    name: profile.name,
    description: profile.description || undefined,
    hairColor: profile.colorMeta.hairColor.explicit ? profile.hairColor : null,
    eyeColor: profile.colorMeta.eyeColor.explicit ? profile.eyeColor : null,
    skinTone: profile.colorMeta.skinTone.explicit ? profile.skinTone : null,
    outfits: profile.colorMeta.outfits.explicit ? profile.outfits : null,
    features: profile.features || undefined,
    referenceImageUrl: profile.referenceImageUrl || undefined,
    sources: profile.sources,
});

const mergeAliasList = (
    existing: string[] | null | undefined,
    incoming: string[] | null | undefined,
    canonicalName: string
): string[] | undefined => {
    const list = new Map<string, string>();
    const canonicalKey = canonicalName.toLowerCase();

    const add = (alias?: string | null) => {
        if (!alias) return;
        const trimmed = alias.trim();
        if (!trimmed) return;
        const key = trimmed.toLowerCase();
        if (key === canonicalKey || list.has(key)) return;
        if (list.size >= 10) return;
        list.set(key, trimmed);
    };

    (existing || []).forEach(add);
    (incoming || []).forEach(add);

    return list.size ? Array.from(list.values()) : undefined;
};

/**
 * POST /api/projects/[id]/characters/ultra-analysis
 * Premium comprehensive analysis combining all methods
 * Cost: credits-based premium feature
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const rateLimitError = await withRateLimit('/api/projects/characters/ultra-analysis');
    if (rateLimitError) return rateLimitError;

    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await context.params;
        const isTemp = projectId === 'temp';

        // Get user and verify credits
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { credits: true, isUnlimited: true },
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        if (!user.isUnlimited && user.credits < ULTRA_ANALYSIS_CREDITS) {
            return NextResponse.json(
                { error: `Insufficient credits. Need ${ULTRA_ANALYSIS_CREDITS}, have ${user.credits}` },
                { status: 402 }
            );
        }

        // For temp projects, skip project lookup
        let project: ProjectWithReferences | null = null;
        if (!isTemp) {
            const projectResult = await requireProject(projectId, userId, {
                include: {
                    pages: { take: 5, orderBy: { pageNumber: 'asc' } },
                    references: { include: { extractedCharacters: true } },
                },
            });
            if ('response' in projectResult) {
                return projectResult.response;
            }
            project = projectResult.project as ProjectWithReferences;
        }

        const payload = await req.json();
        const mangaName = sanitizePromptInput(payload.mangaName, 120);
        const textDescription = sanitizePromptInput(payload.textDescription, 1200);
        const mediaType: SearchMediaType = payload.mediaType === 'anime' || payload.mediaType === 'manga'
            ? payload.mediaType
            : 'auto';
        const useImageColors = payload.useImageColors !== false;

        const allCharacters: Record<string, unknown>[] = [];
        const sourcesUsed: string[] = [];
        let artStyleHint: string | undefined;
        let referenceCount = 0;
        let pageCount = 0;

        const pushCandidates = (items: Record<string, unknown>[], limit?: number) => {
            if (!items.length) return 0;
            const remainingOverall = MAX_MERGE_CHARACTERS - allCharacters.length;
            if (remainingOverall <= 0) return 0;
            const remainingLimit = typeof limit === 'number'
                ? Math.min(limit, remainingOverall)
                : remainingOverall;
            if (remainingLimit <= 0) return 0;
            const take = Math.min(items.length, remainingLimit);
            if (take <= 0) return 0;
            allCharacters.push(...items.slice(0, take));
            return take;
        };

        // Step 1: Search by manga name
        if (mangaName) {
            sourcesUsed.push('search');

            try {
                const result = await searchCharactersOnline(mangaName, 10, {
                    mediaType,
                    useImageColors,
                });

                if (result.artStyle) {
                    artStyleHint = artStyleHint || result.artStyle;
                }

                if (result.characters?.length) {
                    const candidates = result.characters.map(buildMergeCandidate);
                    pushCandidates(candidates);
                }
            } catch (e) {
                logger.error('[ULTRA_SEARCH_ERROR]', e);
            }
        }

        // Step 2: Parse text description
        if (textDescription) {
            sourcesUsed.push('text');
            const textPrompt = `Parse character descriptions: "${textDescription}"
Return JSON: { "characters": [{ "name", "hairColor", "eyeColor", "skinTone", "outfits", "features" }] }
Use null for any color that is unknown or unspecified.`;

            try {
                const result = await withRetry(
                    () => getTextGenAI().models.generateContent({
                        model: 'gemini-3-flash-preview',
                        contents: textPrompt,
                    }),
                    'Ultra analysis text',
                    logger
                );
                const text = result.text?.replace(/```json?\n?|\n?```/g, '').trim() || '{}';
                const jsonStr = extractJsonObject(text);
                const parsed = CharacterEnvelopeSchema.safeParse(JSON.parse(jsonStr));
                if (parsed.success) {
                    artStyleHint = artStyleHint || parsed.data.artStyle;
                    const normalized = (parsed.data.characters || [])
                        .map(profile => normalizeProfileInput(normalizeUnknownColors(profile)))
                        .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
                    const candidates = normalized.map(buildMergeCandidate);
                    pushCandidates(candidates, MAX_TEXT_CHARACTERS);
                }
            } catch (e) {
                logger.error('[ULTRA_TEXT_ERROR]', e);
            }
        }

        // Step 3: Analyze reference images (only for real projects)
        if (project && project.references.length > 0 && allCharacters.length < MAX_MERGE_CHARACTERS) {
            sourcesUsed.push('references');
            for (const ref of project.references) {
                if (referenceCount >= MAX_REFERENCE_CHARACTERS || allCharacters.length >= MAX_MERGE_CHARACTERS) break;

                if (ref.extractedCharacters.length > 0) {
                    const normalized = ref.extractedCharacters
                        .map(character => normalizeProfileInput(normalizeUnknownColors({
                            name: character.name,
                            description: character.description ?? undefined,
                            hairColor: character.hairColor,
                            eyeColor: character.eyeColor,
                            skinTone: character.skinTone,
                            outfits: character.outfits,
                            features: character.features ?? undefined,
                            referenceImageUrl: character.referenceImageUrl ?? undefined,
                            sources: character.sources ?? undefined,
                        })))
                        .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
                    const candidates = normalized.map(buildMergeCandidate);
                    referenceCount += pushCandidates(candidates, MAX_REFERENCE_CHARACTERS - referenceCount);
                    continue;
                }

                if (ref.extractedData) {
                    const extracted = ref.extractedData as { characters?: unknown[] };
                    if (extracted.characters) {
                        const normalized = (extracted.characters as Record<string, unknown>[])
                            .map(character => normalizeProfileInput(normalizeUnknownColors(character)))
                            .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
                        const candidates = normalized.map(buildMergeCandidate);
                        referenceCount += pushCandidates(candidates, MAX_REFERENCE_CHARACTERS - referenceCount);
                    }
                }
            }
        }

        // Step 4: Analyze sample pages (only for real projects)
        if (project && project.pages.length > 0 && allCharacters.length < MAX_MERGE_CHARACTERS) {
            sourcesUsed.push('pages');
            for (const page of project.pages.slice(0, 3)) {
                if (pageCount >= MAX_PAGE_CHARACTERS || allCharacters.length >= MAX_MERGE_CHARACTERS) break;
                try {
                    const base64 = await getFileAsBase64(page.originalUrl);
                    const mimeType = detectMimeType(base64);

                    const pagePrompt = `Analyze this manga page and identify characters with their likely colors.
Return JSON: { "characters": [{ "name", "hairColor", "eyeColor", "skinTone", "features" }] }
Use null for any color that is not visible or unclear.`;

                    const result = await withVisionSlot(() =>
                        withRetry(
                            () => getVisionGenAI().models.generateContent({
                                model: 'gemini-3-flash-preview',
                                contents: [
                                    { text: pagePrompt },
                                    { inlineData: { data: base64, mimeType } },
                                ],
                            }),
                            'Ultra analysis page',
                            logger
                        )
                    );
                    const text = result.text?.replace(/```json?\n?|\n?```/g, '').trim() || '{}';
                    const jsonStr = extractJsonObject(text);
                    const parsed = CharacterEnvelopeSchema.safeParse(JSON.parse(jsonStr));
                    if (parsed.success) {
                        const normalized = (parsed.data.characters || [])
                            .map(profile => normalizeProfileInput(normalizeUnknownColors(profile)))
                            .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
                        const candidates = normalized.map(buildMergeCandidate);
                        pageCount += pushCandidates(candidates, MAX_PAGE_CHARACTERS - pageCount);
                    }
                } catch (e) {
                    logger.error('[ULTRA_PAGE_ERROR]', e);
                }
            }
        }

        // Step 5: Merge and deduplicate (skip when empty)
        let mergedCharacters: Array<MergeEntry & { normalized: NormalizedCharacterProfile }> = [];
        let mergedArtStyle = artStyleHint;
        let sourcesForResponse = sourcesUsed;

        if (allCharacters.length > 0) {
            const mergePrompt = `Merge these character profiles into a single accurate list, combining duplicates:
${JSON.stringify(allCharacters)}

Return JSON with merged, deduplicated characters:
{
  "characters": [{ "name", "hairColor", "eyeColor", "skinTone", "outfits", "features", "confidence": 0-1 }],
  "artStyle": "description for colorization prompts"
}
Use null for any color that remains unknown.`;

            const mergeResult = await withRetry(
                () => getTextGenAI().models.generateContent({
                    model: 'gemini-3-flash-preview',
                    contents: mergePrompt,
                }),
                'Ultra analysis merge',
                logger
            );

            const mergeText = mergeResult.text?.replace(/```json?\n?|\n?```/g, '').trim() || '{}';
            const mergeJson = extractJsonObject(mergeText);
            const mergedParsed = MergeSchema.safeParse(JSON.parse(mergeJson));
            if (!mergedParsed.success) {
                return NextResponse.json(
                    { error: 'Failed to parse merge result', details: mergedParsed.error.issues },
                    { status: 500 }
                );
            }

            const mergedEntries: MergeEntry[] = (mergedParsed.data.characters || [])
                .map(entry => ({
                    raw: entry,
                    normalized: normalizeProfileInput(normalizeUnknownColors(entry)),
                    confidence: entry.confidence,
                }));

            mergedCharacters = mergedEntries.filter(
                (entry): entry is MergeEntry & { normalized: NormalizedCharacterProfile } => Boolean(entry.normalized)
            );
            mergedArtStyle = mergedParsed.data.artStyle || artStyleHint;
            sourcesForResponse = [...sourcesUsed, 'merge'];
        }

        const merged = {
            artStyle: mergedArtStyle,
            characters: mergedCharacters,
        };

        const sourceCitations = sourcesForResponse.map(source => ({ source }));
        const mergeSources = (
            existing: NormalizedCharacterProfile['sources'] | undefined,
            extra: NormalizedCharacterProfile['sources']
        ) => {
            const merged = [...(existing || []), ...extra];
            if (!merged.length) return undefined;
            const seen = new Set<string>();
            return merged.filter(entry => {
                const key = `${entry.source.toLowerCase()}|${entry.url || ''}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        };
        const confidence = merged.characters.length
            ? merged.characters[0]?.confidence ?? 0.9
            : 0;

        if (!user.isUnlimited) {
            const deduction = await prisma.user.updateMany({
                where: { id: userId, credits: { gte: ULTRA_ANALYSIS_CREDITS } },
                data: { credits: { decrement: ULTRA_ANALYSIS_CREDITS } },
            });

            if (deduction.count === 0) {
                return NextResponse.json(
                    { error: 'Insufficient credits - please try again' },
                    { status: 402 }
                );
            }

            if (isTemp) {
                logger.info(`[ULTRA_ANALYSIS] Deducted ${ULTRA_ANALYSIS_CREDITS} credits for temp analysis`, { userId });
            }
        } else if (isTemp) {
            logger.info('[ULTRA_ANALYSIS] Unlimited user temp analysis', { userId });
        }

        const saveErrors: Array<{ name: string; error: string }> = [];

        // For temp project, return profiles without saving
        if (isTemp) {
            return NextResponse.json({
                success: true,
                cost: ULTRA_ANALYSIS_CREDITS,
                artStyle: merged.artStyle,
                profiles: merged.characters.map(entry => ({
                    ...entry.normalized,
                    sources: mergeSources(entry.normalized.sources, sourceCitations),
                })),
                confidence,
                sources: sourcesForResponse,
                saveErrors,
            });
        }

        if (merged.characters.length === 0) {
            return NextResponse.json({
                success: true,
                cost: ULTRA_ANALYSIS_CREDITS,
                artStyle: merged.artStyle,
                profiles: [],
                confidence,
                sources: sourcesForResponse,
                saveErrors,
            });
        }

        // Step 6: Save profiles (only for real projects)
        const created = [];
        for (const entry of merged.characters) {
            const char = entry.normalized;
            try {
                const existing = await prisma.characterProfile.findUnique({
                    where: { projectId_name: { projectId, name: char.name } },
                });

                if (existing) {
                    const incomingSources = mergeSources(char.sources, sourceCitations) || [];
                    const existingSources = Array.isArray(existing.sources)
                        ? (existing.sources as NormalizedCharacterProfile['sources'])
                        : undefined;
                    const mergedSources = mergeSources(existingSources, incomingSources);
                    const existingMeta = deriveColorMetaFromValues({
                        hairColor: existing.hairColor,
                        eyeColor: existing.eyeColor,
                        skinTone: existing.skinTone,
                        outfits: existing.outfits,
                        colorMeta: existing.colorMeta,
                    });
                    const mergedAliases = mergeAliasList(existing.aliases, char.aliases, char.name);
                    const mergedColorMeta = {
                        hairColor: { explicit: existingMeta.hairColor.explicit || char.colorMeta.hairColor.explicit },
                        eyeColor: { explicit: existingMeta.eyeColor.explicit || char.colorMeta.eyeColor.explicit },
                        skinTone: { explicit: existingMeta.skinTone.explicit || char.colorMeta.skinTone.explicit },
                        outfits: { explicit: existingMeta.outfits.explicit || char.colorMeta.outfits.explicit },
                    };

                    // Update existing
                    const updated = await prisma.characterProfile.update({
                        where: { id: existing.id },
                        data: {
                            aliases: mergedAliases ?? existing.aliases,
                            description: char.description ?? existing.description,
                            referenceImageUrl: char.referenceImageUrl ?? existing.referenceImageUrl,
                            hairColor: char.colorMeta.hairColor.explicit ? char.hairColor : existing.hairColor,
                            eyeColor: char.colorMeta.eyeColor.explicit ? char.eyeColor : existing.eyeColor,
                            skinTone: char.colorMeta.skinTone.explicit ? char.skinTone : existing.skinTone,
                            outfits: char.colorMeta.outfits.explicit ? char.outfits : existing.outfits,
                            features: char.features || existing.features,
                            sources: mergedSources,
                            colorMeta: mergedColorMeta,
                        },
                    });
                    created.push(updated);
                } else {
                    // Create new
                    const profile = await prisma.characterProfile.create({
                        data: {
                            projectId,
                            name: char.name,
                            description: char.description,
                            aliases: char.aliases,
                            hairColor: char.hairColor,
                            eyeColor: char.eyeColor,
                            skinTone: char.skinTone,
                            outfits: char.outfits,
                            features: char.features,
                            referenceImageUrl: char.referenceImageUrl,
                            sources: mergeSources(char.sources, sourceCitations),
                            colorMeta: char.colorMeta,
                        },
                    });
                    created.push(profile);
                }
            } catch (e) {
                const message = e instanceof Error ? e.message : 'Failed to save profile';
                saveErrors.push({ name: char.name, error: message });
                logger.error('[ULTRA_SAVE_ERROR]', e);
            }
        }

        return NextResponse.json({
            success: true,
            cost: ULTRA_ANALYSIS_CREDITS,
            artStyle: merged.artStyle,
            profiles: created,
            confidence,
            sources: sourcesForResponse,
            saveErrors,
        });
    } catch (error) {
        logger.error('[ULTRA_ANALYSIS_ERROR]', error);
        return NextResponse.json({ error: 'Ultra analysis failed' }, { status: 500 });
    }
}
