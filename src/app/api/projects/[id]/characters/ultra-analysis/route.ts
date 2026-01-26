import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { getTextGenAI, getVisionGenAI } from '@/lib/ai/gemini';
import { withRateLimit } from '@/lib/security/rate-limit';
import { getFileAsBase64 } from '@/lib/storage';
import { CharacterInputSchema, normalizeProfileInput, type NormalizedCharacterProfile } from '@/lib/characters/character-profile';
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
        const mangaName = typeof payload.mangaName === 'string' ? payload.mangaName.trim() : '';
        const textDescription = typeof payload.textDescription === 'string' ? payload.textDescription.trim() : '';
        const mediaType: SearchMediaType = payload.mediaType === 'anime' || payload.mediaType === 'manga'
            ? payload.mediaType
            : 'auto';
        const useImageColors = payload.useImageColors !== false;

        const allCharacters: Record<string, unknown>[] = [];
        const sourcesUsed: string[] = [];
        let artStyleHint: string | undefined;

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
                    allCharacters.push(...result.characters);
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
                        .map(profile => normalizeProfileInput(profile))
                        .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
                    allCharacters.push(...normalized);
                }
            } catch (e) {
                logger.error('[ULTRA_TEXT_ERROR]', e);
            }
        }

        // Step 3: Analyze reference images (only for real projects)
        if (project && project.references.length > 0) {
            sourcesUsed.push('references');
            for (const ref of project.references) {
                if (ref.extractedCharacters.length > 0) {
                    for (const character of ref.extractedCharacters) {
                        allCharacters.push({
                            name: character.name,
                            description: character.description ?? undefined,
                            hairColor: character.hairColor,
                            eyeColor: character.eyeColor,
                            skinTone: character.skinTone,
                            outfits: character.outfits,
                            features: character.features ?? undefined,
                            referenceImageUrl: character.referenceImageUrl ?? undefined,
                            sources: character.sources ?? undefined,
                        });
                    }
                    continue;
                }

                if (ref.extractedData) {
                    const extracted = ref.extractedData as { characters?: unknown[] };
                    if (extracted.characters) {
                        allCharacters.push(...(extracted.characters as Record<string, unknown>[]));
                    }
                }
            }
        }

        // Step 4: Analyze sample pages (only for real projects)
        if (project && project.pages.length > 0) {
            sourcesUsed.push('pages');
            for (const page of project.pages.slice(0, 3)) {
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
                            .map(profile => normalizeProfileInput(profile))
                            .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
                        allCharacters.push(...normalized);
                    }
                } catch (e) {
                    logger.error('[ULTRA_PAGE_ERROR]', e);
                }
            }
        }

        // Step 5: Merge and deduplicate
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
                normalized: normalizeProfileInput(entry),
                confidence: entry.confidence,
            }));

        const merged = {
            artStyle: mergedParsed.data.artStyle || artStyleHint,
            characters: mergedEntries.filter((entry): entry is MergeEntry & { normalized: NormalizedCharacterProfile } => Boolean(entry.normalized)),
        };

        const sourceCitations = [...sourcesUsed, 'merge'].map(source => ({ source }));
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
                confidence: merged.characters[0]?.confidence || 0.9,
                sources: [...sourcesUsed, 'merge'],
            });
        }

        // Step 6: Save profiles (only for real projects)
        const created = [];
        for (const entry of merged.characters) {
            try {
                const char = entry.normalized;
                const mergedSources = mergeSources(char.sources, sourceCitations);
                const existing = await prisma.characterProfile.findUnique({
                    where: { projectId_name: { projectId, name: char.name } },
                });

                if (existing) {
                    const aliasUpdate = char.aliases.length ? { aliases: char.aliases } : {};
                    // Update existing
                    const updated = await prisma.characterProfile.update({
                        where: { id: existing.id },
                        data: {
                            ...aliasUpdate,
                            hairColor: char.hairColor,
                            eyeColor: char.eyeColor,
                            skinTone: char.skinTone,
                            outfits: char.outfits,
                            features: char.features || existing.features,
                            sources: mergedSources,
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
                            sources: mergedSources,
                        },
                    });
                    created.push(profile);
                }
            } catch (e) {
                logger.error('[ULTRA_SAVE_ERROR]', e);
            }
        }

        return NextResponse.json({
            success: true,
            cost: ULTRA_ANALYSIS_CREDITS,
            artStyle: merged.artStyle,
            profiles: created,
            confidence: merged.characters?.[0]?.confidence || 0.9,
            sources: [...sourcesUsed, 'merge'],
        });
    } catch (error) {
        logger.error('[ULTRA_ANALYSIS_ERROR]', error);
        return NextResponse.json({ error: 'Ultra analysis failed' }, { status: 500 });
    }
}
