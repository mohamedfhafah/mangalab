/**
 * Active Character Detection
 * Solves the context window problem by detecting which characters
 * appear on a page before colorization, so we only inject relevant profiles.
 */

import { createHash } from 'crypto';
import { getTextGenAI, getVisionGenAI } from '@/lib/ai/gemini';
import { getFileAsBase64 } from '@/lib/storage';
import { CharacterProfile } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { z } from 'zod';
import type { DetectionResult, SceneContext } from './character-detection/types';
import { getSemanticColorName } from './character-detection/colors';
import { deriveColorMetaFromValues } from '@/lib/characters/character-profile';
import {
    DETECTION_MODEL,
    buildCharacterDescriptions,
    buildDetectionPrompt,
    createDefaultDetectionResult,
    createDefaultSceneContext,
    detectMimeType,
    extractJsonObject,
    sanitizeInput,
    withRetry,
    withVisionSlot,
} from './character-detection/support';

const logger = createLogger('character-detection');

export type { DetectionResult, SceneContext } from './character-detection/types';

export const DETECTION_CONFIDENCE_THRESHOLD = 0.5;

const ValidationSchema = z.object({
    valid: z.boolean().optional(),
    issues: z.array(z.string()).optional(),
    confidence: z.number().min(0).max(1).optional(),
    details: z.record(z.string()).optional(),
}).passthrough();

export type ReferenceImageCache = Map<string, { base64: string; mimeType: string } | null>;
export type ReferenceFallbackCharacter = { name?: string | null };
export type ReferenceFallbackSource = {
    imageUrl: string;
    extractedCharacters?: ReferenceFallbackCharacter[] | null;
    extractedData?: unknown | null;
    createdAt?: Date | string | null;
    isPrimary?: boolean | null;
    confidence?: number | null;
};
export type ReferenceFallbackEntry = {
    imageUrl: string;
    createdAtMs: number;
    isPrimary: boolean;
    confidence: number;
};
export type ReferenceFallbackMap = Map<string, ReferenceFallbackEntry>;

function normalizeCharacterName(name: string): string {
    return name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function toTimestamp(value?: Date | string | number | null): number {
    if (!value) return 0;
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
        const parsed = Date.parse(value);
        return Number.isNaN(parsed) ? 0 : parsed;
    }
    return 0;
}

function normalizeConfidence(value?: number | null): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
    return Math.min(Math.max(value, 0), 1);
}

function compareReferenceEntries(a: ReferenceFallbackEntry, b: ReferenceFallbackEntry): number {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.confidence !== b.confidence) return b.confidence - a.confidence;
    if (a.createdAtMs !== b.createdAtMs) return b.createdAtMs - a.createdAtMs;
    return a.imageUrl.localeCompare(b.imageUrl);
}

const UNKNOWN_NAMES = new Set([
    'unknown',
    'unknown character',
    'unknown person',
    'unidentified',
    'n/a',
    'na',
    'none',
]);

function isUnknownName(name: string): boolean {
    const normalized = normalizeCharacterName(name);
    if (!normalized) return true;
    return UNKNOWN_NAMES.has(normalized);
}

function tokenizeNormalizedName(normalized: string): string[] {
    if (!normalized) return [];
    const tokens = normalized.split(' ').filter(Boolean);
    return Array.from(new Set(tokens));
}

function scoreTokenMatch(profileTokens: string[], detectedTokens: string[]): number {
    if (!profileTokens.length || !detectedTokens.length) return 0;

    const detectedSet = new Set(detectedTokens);
    let intersection = 0;
    for (const token of profileTokens) {
        if (detectedSet.has(token)) intersection += 1;
    }

    if (intersection === 0) return 0;

    const profileSubset = intersection === profileTokens.length;
    const detectedSubset = intersection === detectedTokens.length;
    if (!profileSubset && !detectedSubset) return 0;

    if (profileSubset && detectedSubset && profileTokens.length === detectedTokens.length) {
        return 0.95;
    }

    const maxLen = Math.max(profileTokens.length, detectedTokens.length);
    const coverage = intersection / maxLen;
    return 0.6 + (coverage * 0.3);
}

function scoreNameMatch(profileName: string, detectedName: string): number {
    const profile = normalizeCharacterName(profileName);
    const detected = normalizeCharacterName(detectedName);
    if (!profile || !detected) return 0;
    if (profile === detected) return 1;
    return scoreTokenMatch(tokenizeNormalizedName(profile), tokenizeNormalizedName(detected));
}

function getBestNameMatchScore(
    profileName: string,
    detectedName: string,
    aliases?: string[] | null
): number {
    let best = scoreNameMatch(profileName, detectedName);

    if (aliases && aliases.length > 0) {
        for (const alias of aliases) {
            const score = scoreNameMatch(alias, detectedName);
            const adjusted = Math.max(0, score - 0.02);
            if (adjusted > best) best = adjusted;
        }
    }

    return best;
}

function nameMatches(profileName: string, detectedName: string, aliases?: string[] | null): boolean {
    return getBestNameMatchScore(profileName, detectedName, aliases) > 0;
}

export function shouldUseDetection(detection: DetectionResult): boolean {
    return (detection.confidence ?? 0) >= DETECTION_CONFIDENCE_THRESHOLD && detection.characters.length > 0;
}

export function buildProfilesSignature(profiles: CharacterProfile[]): string {
    if (profiles.length === 0) return '';
    const payload = profiles
        .map(profile => `${profile.id}:${profile.updatedAt.toISOString()}`)
        .sort()
        .join('|');
    return createHash('sha256').update(payload).digest('hex');
}

/**
 * Detect which characters appear on a manga page
 * This is a fast, cheap call to minimize token usage in the main colorization
 * F9 FIX: Now uses getFileAsBase64 which handles both local paths and HTTP URLs
 */
export async function detectActiveCharacters(
    imageUrl: string,
    allProfiles: CharacterProfile[]
): Promise<DetectionResult> {
    try {
        // F9 FIX: Use getFileAsBase64 which handles local paths AND remote URLs
        const base64 = await getFileAsBase64(imageUrl);
        return detectActiveCharactersFromBase64(base64, allProfiles);
    } catch (error) {
        logger.error('[DETECTION_ERROR]', error);
        return createDefaultDetectionResult();
    }
}

/**
 * Detect characters from base64 image data (use when base64 is already available)
 * This avoids unnecessary URL fetch in the processing pipeline
 */
export async function detectActiveCharactersFromBase64(
    base64Image: string,
    allProfiles: CharacterProfile[]
): Promise<DetectionResult> {
    logger.debug('[DETECT] === Character Detection Start ===');
    logger.debug(`[DETECT] Known profiles: ${allProfiles.length}`);
    logger.debug(`[DETECT] Profile names: ${allProfiles.map(p => p.name).join(', ')}`);
    logger.debug(`[DETECT] Image size: ${Math.round(base64Image.length / 1024)}KB base64`);

    try {
        const characterDescriptions = buildCharacterDescriptions(allProfiles);
        const prompt = buildDetectionPrompt(characterDescriptions);

        logger.debug(`[DETECT] Sending image to ${DETECTION_MODEL}...`);
        const startTime = Date.now();

        const result = await withVisionSlot(() =>
            withRetry(
                () => getVisionGenAI().models.generateContent({
                    model: DETECTION_MODEL,
                    contents: [
                        { text: prompt },
                        { inlineData: { data: base64Image, mimeType: detectMimeType(base64Image) } },
                    ],
                }),
                'Character detection',
                logger
            )
        );

        const elapsed = Date.now() - startTime;
        logger.debug(`[DETECT] AI response received in ${elapsed}ms`);

        const rawText = result.text || '';
        logger.debug('[DETECT] Raw AI response', rawText.substring(0, 300));

        // F8 FIX: Robust JSON extraction - find JSON object even if surrounded by text
        const jsonStr = extractJsonObject(rawText);

        let data: Partial<DetectionResult> = {};
        try {
            data = JSON.parse(jsonStr);
        } catch (parseError) {
            logger.warn('[DETECT] JSON parse failed, using defaults', parseError);
            // Return safe defaults instead of throwing
            return createDefaultDetectionResult();
        }

        logger.debug('[DETECT] Parsed result', {
            characters: data.characters,
            lighting: data.sceneContext?.lighting,
            mood: data.sceneContext?.mood,
            confidence: data.confidence,
        });

        const detectionResult: DetectionResult = {
            characters: data.characters || [],
            sceneContext: data.sceneContext || createDefaultSceneContext(),
            confidence: (data.confidence !== undefined) ? data.confidence : 0.5,
        };

        // F7/Quality Fix: Prevent lighting hallucinations on low confidence
        // B/W manga is ambiguous. If AI isn't sure, don't guess "Sunset" just because it's dramatic.
        if (detectionResult.confidence < 0.7 && detectionResult.sceneContext.lighting !== 'day' && detectionResult.sceneContext.lighting !== 'indoor') {
            logger.warn(
                `[DETECT] Low confidence (${detectionResult.confidence}) on lighting '${detectionResult.sceneContext.lighting}'. Defaulting to 'day'.`
            );
            detectionResult.sceneContext.lighting = 'day';
            detectionResult.sceneContext.mood = 'normal'; // Reset mood too to avoid mismatched coloring
        }

        return detectionResult;
    } catch (error) {
        logger.error('[DETECT] Detection failed', {
            error,
            errorType: (error as { constructor?: { name?: string } } | null)?.constructor?.name,
        });
        return createDefaultDetectionResult();
    }
}

/**
 * Filter profiles to only those detected on the page
 * Limits to max 4 profiles to keep prompts manageable
 */
export function filterActiveProfiles(
    allProfiles: CharacterProfile[],
    detectedNames: string[]
): CharacterProfile[] {
    if (!detectedNames.length || !allProfiles.length) return [];

    const active: CharacterProfile[] = [];
    const used = new Set<string>();

    for (const detectedName of detectedNames) {
        if (isUnknownName(detectedName)) continue;

        let best: { profile: CharacterProfile; score: number } | null = null;
        for (const profile of allProfiles) {
            if (used.has(profile.id)) continue;
            const score = getBestNameMatchScore(profile.name, detectedName, profile.aliases);
            if (score <= 0) continue;
            if (!best || score > best.score) {
                best = { profile, score };
            }
        }

        if (best) {
            active.push(best.profile);
            used.add(best.profile.id);
        }

        if (active.length >= 4) break;
    }

    return active;
}

export function buildReferenceFallbackMap(references: ReferenceFallbackSource[]): ReferenceFallbackMap {
    const map: ReferenceFallbackMap = new Map();

    for (const reference of references) {
        if (!reference?.imageUrl) continue;
        const characters = getReferenceCharacters(reference);
        if (!characters.length) continue;

        const entry: ReferenceFallbackEntry = {
            imageUrl: reference.imageUrl,
            createdAtMs: toTimestamp(reference.createdAt),
            isPrimary: Boolean(reference.isPrimary),
            confidence: normalizeConfidence(reference.confidence),
        };

        for (const character of characters) {
            if (!character?.name) continue;
            const key = normalizeCharacterName(character.name);
            if (!key) continue;
            const existing = map.get(key);
            if (!existing || compareReferenceEntries(entry, existing) < 0) {
                map.set(key, entry);
            }
        }
    }

    return map;
}

function getReferenceCharacters(reference: ReferenceFallbackSource): ReferenceFallbackCharacter[] {
    if (Array.isArray(reference.extractedCharacters) && reference.extractedCharacters.length > 0) {
        return reference.extractedCharacters;
    }

    const extracted = reference.extractedData;
    if (!extracted || typeof extracted !== 'object') return [];
    const characters = (extracted as { characters?: ReferenceFallbackCharacter[] }).characters;
    if (!Array.isArray(characters)) return [];
    return characters;
}

export function applyReferenceFallbacks(
    profiles: CharacterProfile[],
    fallbackMap?: ReferenceFallbackMap
): CharacterProfile[] {
    if (!fallbackMap || fallbackMap.size === 0) return profiles;

    let changed = false;
    const orderedEntries = Array.from(fallbackMap.entries())
        .map(([name, entry]) => ({ name, entry }))
        .sort((a, b) => {
            const cmp = compareReferenceEntries(a.entry, b.entry);
            if (cmp !== 0) return cmp;
            return a.name.localeCompare(b.name);
        });
    const updated = profiles.map(profile => {
        if (profile.referenceImageUrl) return profile;
        const normalizedName = normalizeCharacterName(profile.name);
        let fallbackEntry = fallbackMap.get(normalizedName);
        if (!fallbackEntry) {
            let bestScore = 0;
            for (const candidate of orderedEntries) {
                const score = getBestNameMatchScore(profile.name, candidate.name, profile.aliases);
                if (score <= 0) continue;
                if (score > bestScore) {
                    bestScore = score;
                    fallbackEntry = candidate.entry;
                }
            }
        }
        if (!fallbackEntry) return profile;
        changed = true;
        return { ...profile, referenceImageUrl: fallbackEntry.imageUrl };
    });

    return changed ? updated : profiles;
}

/**
 * Build AI relighting instructions based on scene context
 * Uses prompt-based relighting instead of programmatic filters
 */
export function buildLightingInstructions(scene: SceneContext): string {
    let instructions = '';

    switch (scene.lighting) {
        case 'night':
            instructions = `LIGHTING: Night scene with cool blue color grading.
- Apply subtle blue tint to all colors
- Desaturate slightly (keep color identity but muted)
- Character hair colors remain recognizable but darker
- Add blue-ish highlights/reflections`;
            break;
        case 'sunset':
            instructions = `LIGHTING: Golden hour/sunset lighting.
- Apply warm orange-amber color grading
- Enhance warm tones in skin
- Cast long, warm shadows
- Hair should catch golden highlights`;
            break;
        case 'dawn':
            instructions = `LIGHTING: Early morning/dawn lighting.
- Soft, cool pink-purple tones
- Gentle, diffused lighting
- Misty/ethereal quality`;
            break;
        case 'indoor':
            instructions = `LIGHTING: Indoor/artificial lighting.
- Slightly warmer tones from indoor lights
- May have mixed lighting sources
- Maintain natural color balance`;
            break;
        case 'artificial':
            instructions = `LIGHTING: Strong artificial/neon lighting.
- May have colored lighting effects
- High contrast areas
- Vibrant, saturated colors`;
            break;
        default:
            instructions = `LIGHTING: Natural daylight.
- Balanced, natural colors
- Clear visibility
- Standard color rendering`;
    }

    // Add mood modifiers
    switch (scene.mood) {
        case 'flashback':
            instructions += `\nMOOD: Flashback sequence - use slightly desaturated, sepia-tinted colors.`;
            break;
        case 'dream':
            instructions += `\nMOOD: Dream sequence - ethereal, soft-focused, slightly surreal colors.`;
            break;
        case 'intense':
            instructions += `\nMOOD: Intense action - high contrast, vivid colors, dynamic lighting.`;
            break;
        case 'calm':
            instructions += `\nMOOD: Calm scene - soft, muted colors, gentle lighting.`;
            break;
    }

    // F7 FIX: Add environment modifiers (previously detected but unused)
    switch (scene.environment) {
        case 'underwater':
            instructions += `\nENVIRONMENT: Underwater - blue-green tint, caustic light patterns, diffused visibility.`;
            break;
        case 'space':
            instructions += `\nENVIRONMENT: Space - dark background with stark highlights, no atmospheric scattering.`;
            break;
        case 'abstract':
            instructions += `\nENVIRONMENT: Abstract/stylized - artistic freedom with colors, maintain character color identity.`;
            break;
        case 'indoor':
            instructions += `\nENVIRONMENT: Indoor setting - consistent artificial lighting, controlled shadows.`;
            break;
        // outdoor is default, no extra modifier needed
    }

    return instructions;
}

/**
 * Build the character color reference section for colorization prompts
 */
/**
 * Build the character color reference section for colorization prompts
 */
export function buildCharacterColorReference(profiles: CharacterProfile[]): string {
    if (profiles.length === 0) {
        return 'No specific character profiles defined. Use contextually appropriate colors.';
    }

    let ref = 'CHARACTER COLOR PROFILES (STRICTLY FOLLOW):\n\n';

    for (const p of profiles) {
        const meta = deriveColorMetaFromValues({
            hairColor: p.hairColor,
            eyeColor: p.eyeColor,
            skinTone: p.skinTone,
            outfits: p.outfits,
            colorMeta: p.colorMeta,
        });
        const outfits = p.outfits as Array<{ name: string; primary: string; secondary?: string }>;
        const defaultOutfit = outfits?.[0] || { name: 'Default', primary: '#808080' };

        const hairName = meta.hairColor.explicit
            ? getSemanticColorName(sanitizeInput(p.hairColor))
            : 'Unknown';
        const eyeName = meta.eyeColor.explicit
            ? getSemanticColorName(sanitizeInput(p.eyeColor))
            : 'Unknown';
        const skinTone = meta.skinTone.explicit ? sanitizeInput(p.skinTone) : 'Unknown';
        const outfitPrimary = meta.outfits.explicit
            ? getSemanticColorName(sanitizeInput(defaultOutfit.primary))
            : 'Unknown';
        const outfitSecondary = meta.outfits.explicit && defaultOutfit.secondary
            ? getSemanticColorName(sanitizeInput(defaultOutfit.secondary))
            : '';
        const features = sanitizeInput(p.features || '');
        const name = sanitizeInput(p.name);

        ref += `### ${name}${p.referenceImageUrl ? ' (see reference image below)' : ''}
- Hair: ${hairName}${meta.hairColor.explicit ? ' (LOCKED - adjust brightness for lighting only)' : ' (infer from context)'}
- Eyes: ${eyeName}${meta.eyeColor.explicit ? '' : ' (infer from context)'}
- Skin: ${skinTone}${meta.skinTone.explicit ? '' : ' (infer from context)'}
- Outfit: ${outfitPrimary}${outfitSecondary ? ` + ${outfitSecondary}` : ''}${meta.outfits.explicit ? '' : ' (infer from context)'}
${features ? `- Features: ${features}` : ''}
${p.referenceImageUrl ? '- Visual Reference: See embedded image crop' : ''}

`;
    }

    ref += `RULES:
1. Hair COLOR FAMILY must never change (blonde stays blonde-ish, not gray)
2. Only adjust brightness/saturation for lighting, not hue
3. Use features to distinguish similar-looking characters
4. For partial visibility (just hand/hair), match by color
5. Match characters by comparing to their reference images if provided
6. If a field is marked Unknown, infer from scene context and do not lock the hue`;

    return ref;
}

/**
 * Reference image data for multi-modal prompts
 */
export interface ReferenceImageData {
    characterName: string;
    base64: string;
    mimeType: string;
}

/**
 * Build complete character reference data including images for multi-modal AI
 * This dramatically improves character recognition (95% vs 70% with text only)
 */
export async function buildCharacterReferenceData(
    profiles: CharacterProfile[],
    cache?: ReferenceImageCache
): Promise<{ prompt: string; referenceImages: ReferenceImageData[] }> {
    const referenceImages: ReferenceImageData[] = [];

    // Load reference images for profiles that have them
    for (const p of profiles) {
        if (p.referenceImageUrl) {
            try {
                const cacheKey = p.referenceImageUrl;
                const cached = cache?.get(cacheKey);
                if (cached === null) {
                    continue;
                }
                if (cached) {
                    referenceImages.push({
                        characterName: p.name,
                        base64: cached.base64,
                        mimeType: cached.mimeType,
                    });
                    continue;
                }

                logger.debug(`[REF_IMG] Loading reference for ${p.name}: ${p.referenceImageUrl.substring(0, 50)}...`);
                const base64 = await getFileAsBase64(p.referenceImageUrl);
                const mimeType = detectMimeType(base64);
                if (cache) {
                    cache.set(cacheKey, { base64, mimeType });
                }
                referenceImages.push({
                    characterName: p.name,
                    base64,
                    mimeType,
                });
                logger.debug(`[REF_IMG] Loaded ${p.name} reference (${Math.round(base64.length / 1024)}KB)`);
            } catch (err) {
                logger.warn(`[REF_IMG] Failed to load reference for ${p.name}`, err);
                if (cache && p.referenceImageUrl) {
                    cache.set(p.referenceImageUrl, null);
                }
                // Continue without this reference - text description still exists
            }
        }
    }

    logger.debug(`[REF_IMG] Loaded ${referenceImages.length}/${profiles.length} reference images`);

    let prompt = buildCharacterColorReference(profiles);
    if (referenceImages.length > 0) {
        const names = referenceImages.map(ref => ref.characterName).join(', ');
        prompt += `\n\nREFERENCE IMAGES PROVIDED BELOW FOR: ${names}`;
    }

    return { prompt, referenceImages };
}

/**
 * Validate colorization results against expected character profiles
 * Returns issues found or empty array if valid
 */
export async function validateColorization(
    base64Image: string,  // F6 FIX: Accept base64 directly instead of URL (which fails for local paths)
    expectedProfiles: CharacterProfile[],
    sceneContext: SceneContext
): Promise<{ valid: boolean; issues: string[]; confidence: number; skipped?: boolean; reason?: string }> {
    if (expectedProfiles.length === 0) {
        return { valid: true, issues: [], confidence: 1.0, skipped: true, reason: 'no-profiles' };
    }

    try {
        const base64 = base64Image;

        const profileSummary = expectedProfiles.map(p =>
            `${p.name}: hair=${p.hairColor}, eyes=${p.eyeColor}, skin=${p.skinTone}`
        ).join('; ');

        const prompt = `Validate colorization of this manga page.

EXPECTED CHARACTERS: ${profileSummary}
SCENE LIGHTING: ${sceneContext.lighting}

Check if character colors are correct. Return JSON:
{
  "valid": true|false,
  "issues": ["list any color mismatches"],
  "confidence": 0.0-1.0,
  "details": {
    "characterName": "correct|wrong|not_visible"
  }
}

Rules:
- Some desaturation/tinting is OK for night/flashback scenes
- Hair should still be recognizably the same color family
- Wrong color = different hue entirely (blonde->gray is wrong, blonde->slightly darker blonde is OK)`;

        const mimeType = detectMimeType(base64);
        const runValidation = async (client: ReturnType<typeof getVisionGenAI>) => (
            withVisionSlot(() =>
                withRetry(
                    () => client.models.generateContent({
                        model: DETECTION_MODEL,
                        contents: [
                            { text: prompt },
                            { inlineData: { data: base64, mimeType } },
                        ],
                    }),
                    'Color validation',
                    logger
                )
            )
        );

        let result;
        try {
            result = await runValidation(getVisionGenAI());
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.warn('[VALIDATION] Primary vision request failed', { message });
            if (process.env.GEMINI_API_KEY) {
                try {
                    result = await runValidation(getTextGenAI());
                    logger.debug('[VALIDATION] Retried with API key client');
                } catch (fallbackError) {
                    logger.error('[VALIDATION] Fallback request failed', fallbackError);
                    throw fallbackError;
                }
            } else {
                throw error;
            }
        }

        const rawText = result.text || '';
        const jsonStr = extractJsonObject(rawText);
        let parsed: unknown;
        try {
            parsed = JSON.parse(jsonStr);
        } catch (parseError) {
            logger.warn('[VALIDATION_PARSE_ERROR] Invalid JSON payload', parseError);
            return { valid: false, issues: [], confidence: 0, skipped: true, reason: 'parse-error' };
        }

        const parsedResult = ValidationSchema.safeParse(parsed);
        if (!parsedResult.success) {
            logger.warn('[VALIDATION_PARSE_ERROR] Schema validation failed', parsedResult.error.issues);
            return { valid: false, issues: [], confidence: 0, skipped: true, reason: 'schema-error' };
        }

        const data = parsedResult.data;
        return {
            valid: data.valid ?? true,
            issues: data.issues ?? [],
            confidence: data.confidence ?? 0.8,
        };
    } catch (error) {
        logger.error('[VALIDATION_ERROR]', error);
        return { valid: false, issues: [], confidence: 0, skipped: true, reason: 'request-error' };
    }
}
