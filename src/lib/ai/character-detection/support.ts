import type { CharacterProfile } from '@prisma/client';
import type { DetectionResult, SceneContext } from './types';
import { getSemanticColorName } from './colors';
import { deriveColorMetaFromValues } from '@/lib/characters/character-profile';

export const DETECTION_MODEL = 'gemini-3-flash-preview';

const MAX_RETRIES = 4;
const BASE_DELAY = 2000; // 2 seconds
const MAX_DELAY = 30000; // 30 seconds

export function createDefaultSceneContext(): SceneContext {
    return { lighting: 'day', environment: 'outdoor', mood: 'normal' };
}

export function createDefaultDetectionResult(): DetectionResult {
    return {
        characters: [],
        sceneContext: createDefaultSceneContext(),
        confidence: 0,
    };
}

// Retry configuration for API calls (handles 429 rate limits)
function classifyError(error: unknown): 'rate_limit' | 'transient' | 'permanent' {
    const err = error as { status?: number; code?: number; statusCode?: number; message?: string } | null;
    const statusCode = err?.status || err?.code || err?.statusCode;
    const message = (err?.message || String(error)).toLowerCase();

    if (statusCode === 429 || statusCode === 503 ||
        message.includes('resource_exhausted') ||
        message.includes('rate limit') ||
        message.includes('quota exceeded')) {
        return 'rate_limit';
    }

    if (statusCode === 500 || statusCode === 502 || statusCode === 504 ||
        message.includes('timeout') ||
        message.includes('connection') ||
        message.includes('unavailable') ||
        message.includes('try again')) {
        return 'transient';
    }

    return 'permanent';
}

function addJitter(delay: number): number {
    const jitter = delay * 0.3 * (Math.random() * 2 - 1);
    return Math.max(500, delay + jitter);
}

export type LoggerLike = {
    info: (message: string, ...data: unknown[]) => void;
    warn: (message: string, ...data: unknown[]) => void;
    error: (message: string, ...data: unknown[]) => void;
};

export async function withRetry<T>(
    fn: () => Promise<T>,
    context: string,
    logger: LoggerLike
): Promise<T> {
    let lastError: unknown;
    let consecutiveRateLimits = 0;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const result = await fn();
            if (attempt > 0) {
                logger.info(`[DETECT] ${context} succeeded on attempt ${attempt + 1}`);
            }
            return result;
        } catch (error: unknown) {
            lastError = error;
            const errorType = classifyError(error);

            if (errorType === 'permanent') {
                logger.error(`[DETECT] ${context} failed with permanent error`);
                throw error;
            }

            if (attempt >= MAX_RETRIES) {
                logger.error(`[DETECT] ${context} failed after ${MAX_RETRIES + 1} attempts`);
                break;
            }

            let delay: number;
            if (errorType === 'rate_limit') {
                consecutiveRateLimits++;
                delay = Math.min(BASE_DELAY * Math.pow(2, attempt + consecutiveRateLimits), MAX_DELAY);
            } else {
                delay = Math.min(BASE_DELAY * Math.pow(1.5, attempt), MAX_DELAY);
            }

            delay = addJitter(delay);
            logger.warn(`[DETECT] ${context}: ${errorType} error, retrying in ${(delay / 1000).toFixed(1)}s (attempt ${attempt + 1}/${MAX_RETRIES + 1})`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw lastError;
}

const VISION_MAX_CONCURRENCY = Number(process.env.VISION_CONCURRENCY || 2);
let visionActive = 0;
const visionQueue: Array<() => void> = [];

export async function withVisionSlot<T>(fn: () => Promise<T>): Promise<T> {
    if (!Number.isFinite(VISION_MAX_CONCURRENCY) || VISION_MAX_CONCURRENCY <= 0) {
        return fn();
    }

    if (visionActive >= VISION_MAX_CONCURRENCY) {
        await new Promise<void>(resolve => visionQueue.push(resolve));
    }

    visionActive++;
    try {
        return await fn();
    } finally {
        visionActive--;
        const next = visionQueue.shift();
        if (next) next();
    }
}

// F10 FIX: Detect MIME type from base64 header instead of hardcoding PNG
export function detectMimeType(base64: string): string {
    if (base64.startsWith('/9j/')) return 'image/jpeg';
    if (base64.startsWith('iVBOR')) return 'image/png';
    if (base64.startsWith('R0lGOD')) return 'image/gif';
    if (base64.startsWith('UklGR')) return 'image/webp';
    return 'image/webp';
}

// Helper to sanitize user input for prompts to prevent injection
export function sanitizeInput(text: string | null | undefined): string {
    if (!text) return '';
    return text.replace(/[\x00-\x1F\x7F`]/g, '').trim().substring(0, 100);
}

export function extractJsonObject(rawText: string): string {
    let jsonStr = rawText.replace(/```json?\n?|\n?```/g, '').trim();
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        jsonStr = jsonMatch[0];
    }
    return jsonStr;
}

export function buildCharacterDescriptions(allProfiles: CharacterProfile[]): string {
    return allProfiles.map(p => {
        const meta = deriveColorMetaFromValues({
            hairColor: p.hairColor,
            eyeColor: p.eyeColor,
            skinTone: p.skinTone,
            outfits: p.outfits,
            colorMeta: p.colorMeta,
        });
        const outfit = (p.outfits as Array<{ primary?: string }> | null)?.[0] || {};
        const name = sanitizeInput(p.name);
        const aliases = Array.isArray(p.aliases)
            ? p.aliases.map(alias => sanitizeInput(alias)).filter(Boolean)
            : [];
        const hair = meta.hairColor.explicit
            ? sanitizeInput(getSemanticColorName(sanitizeInput(p.hairColor)))
            : '';
        const eyes = meta.eyeColor.explicit
            ? sanitizeInput(getSemanticColorName(sanitizeInput(p.eyeColor)))
            : '';
        const clothes = meta.outfits.explicit
            ? sanitizeInput(getSemanticColorName(sanitizeInput(outfit.primary || 'default')))
            : '';
        const features = sanitizeInput(p.features || '');
        const description = sanitizeInput(p.description || '');
        const aliasText = aliases.length ? `aliases: ${aliases.join(', ')}` : '';
        const details = [
            hair ? `${hair} hair` : '',
            eyes ? `${eyes} eyes` : '',
            clothes ? `${clothes} outfit` : '',
            aliasText,
            features ? `features: ${features}` : '',
            description ? `description: ${description}` : '',
        ].filter(Boolean).join(', ');
        return `- "${name}": ${details || 'appearance unknown'}`;
    }).join('\n');
}

export function buildDetectionPrompt(descriptions: string): string {
    return `Analyze this manga page to identify which specific characters are present.
        
KNOWN CHARACTERS (Select from this list based on visual features):
${descriptions || 'No known characters defined.'}

Return JSON only:
{
  "characters": ["exact_name_from_list", "exact_name_2 (max 4)"],
  "sceneContext": {
    "lighting": "day|night|sunset|dawn|indoor|artificial",
    "environment": "outdoor|indoor|underwater|space|abstract",
    "mood": "normal|flashback|dream|intense|calm"
  },
  "confidence": 0.0-1.0
}

MATCHING RULES:
0. Pages may be black-and-white. If colors are not visible, prioritize hair style, clothing shape, accessories, facial markings, and silhouettes.
1. Compare visual features (hair, eyes, clothes) to the KNOWN CHARACTERS list.
2. If a character on page matches a description, output their EXACT name from the list.
3. If aliases are provided in a description, still output the canonical name in quotes.
4. Example: If you see a boy with spiky blonde hair and the list has 'Naruto: spiky blonde hair', output 'Naruto'.
5. Only output 'Unknown' if the character is clearly specific but matches NO profile.
6. Ignore background crowds.
7. Return at most 4 characters.`;
}
