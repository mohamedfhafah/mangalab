import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';
import type { ColorStyle, Resolution } from '@/types';
import { createLogger } from '@/lib/utils/logger';

// Lazy-initialized Google Gen AI client with Vertex AI
let genAI: GoogleGenAI | null = null;
let genAIText: GoogleGenAI | null = null;
const logger = createLogger('gemini');
const GEMINI_MAX_CONCURRENCY = Number(process.env.GEMINI_CONCURRENCY || 4);
let geminiActive = 0;
const geminiQueue: Array<() => void> = [];

function resolveCredentialsPath(): string | null {
    const rawPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!rawPath) return null;
    return path.isAbsolute(rawPath) ? rawPath : path.resolve(process.cwd(), rawPath);
}

function hasCredentialsFile(filePath: string): boolean {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}

async function withGeminiSlot<T>(fn: () => Promise<T>): Promise<T> {
    if (!Number.isFinite(GEMINI_MAX_CONCURRENCY) || GEMINI_MAX_CONCURRENCY <= 0) {
        return fn();
    }

    if (geminiActive >= GEMINI_MAX_CONCURRENCY) {
        await new Promise<void>(resolve => geminiQueue.push(resolve));
    }

    geminiActive++;
    try {
        return await fn();
    } finally {
        geminiActive--;
        const next = geminiQueue.shift();
        if (next) next();
    }
}

export function getGenAI(): GoogleGenAI {
    if (!genAI) {
        // Check required environment variables
        if (!process.env.GOOGLE_CLOUD_PROJECT) {
            throw new Error(
                'Gemini/Vertex AI not configured. Set GOOGLE_CLOUD_PROJECT in .env and ensure GOOGLE_APPLICATION_CREDENTIALS points to your service account JSON file.'
            );
        }
        const credentialsPath = resolveCredentialsPath();
        if (credentialsPath && !hasCredentialsFile(credentialsPath)) {
            throw new Error(
                `Gemini/Vertex AI credentials file not found at ${credentialsPath}. ` +
                'Set GOOGLE_APPLICATION_CREDENTIALS to a valid service account JSON path or remove GOOGLE_CLOUD_PROJECT to use GEMINI_API_KEY.'
            );
        }

        genAI = new GoogleGenAI({
            vertexai: true,
            project: process.env.GOOGLE_CLOUD_PROJECT,
            location: 'global',
            apiVersion: 'v1beta1',
        });
    }
    return genAI;
}

export function getTextGenAI(): GoogleGenAI {
    if (process.env.GEMINI_API_KEY) {
        if (!genAIText) {
            genAIText = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        }
        return genAIText;
    }

    return getGenAI();
}

export function getVisionGenAI(): GoogleGenAI {
    if (process.env.GOOGLE_CLOUD_PROJECT) {
        const credentialsPath = resolveCredentialsPath();
        if (credentialsPath && !hasCredentialsFile(credentialsPath)) {
            if (process.env.GEMINI_API_KEY) {
                logger.warn(
                    `GOOGLE_APPLICATION_CREDENTIALS missing at ${credentialsPath}. ` +
                    'Falling back to GEMINI_API_KEY for Gemini calls.'
                );
                return getTextGenAI();
            }
            throw new Error(
                `Gemini/Vertex AI credentials file not found at ${credentialsPath}. ` +
                'Set GOOGLE_APPLICATION_CREDENTIALS to a valid service account JSON path or configure GEMINI_API_KEY.'
            );
        }
        return getGenAI();
    }
    return getTextGenAI();
}

// Models - Configurable via environment variables for easy updates
const GEMINI_PRO_MODEL = process.env.GEMINI_PRO_MODEL_NAME || 'gemini-3-pro-image-preview'; // Pro+ tier (HD+/4K)
const GEMINI_FLASH_MODEL = process.env.GEMINI_FLASH_MODEL_NAME || 'gemini-2.5-flash-image'; // Standard tier (HD)

// Resolution to pixel size mapping (portrait manga page, 2:3 aspect ratio)
const RESOLUTION_CONFIG = {
    HD: { width: 1080, height: 1620 },
    HD_PLUS: { width: 1440, height: 2160 },
    FOUR_K: { width: 2160, height: 3240 },
} as const;

// Resolution to API imageSize mapping
const IMAGE_SIZE_MAP: Record<Resolution, string> = {
    HD: '1K',
    HD_PLUS: '2K',
    FOUR_K: '4K',
};

// Detect MIME type from base64 header to avoid hardcoding image/png
function detectMimeType(base64: string): string {
    if (base64.startsWith('/9j/')) return 'image/jpeg';
    if (base64.startsWith('iVBOR')) return 'image/png';
    if (base64.startsWith('R0lGOD')) return 'image/gif';
    if (base64.startsWith('UklGR')) return 'image/webp';
    return 'image/webp';
}

// Color style prompts
const STYLE_PROMPTS = {
    ANIME: 'vibrant anime coloring with cel-shading, high saturation, clean line art',
    REALISTIC: 'realistic cinematic coloring with naturalistic lighting, subtle gradients',
    SOFT: 'soft pastel colors with gentle gradients, dreamy aesthetic',
    CUSTOM: '',
} as const;

// Language code to name mapping
const LANGUAGE_NAMES: Record<string, string> = {
    en: 'English',
    zh: 'Mandarin Chinese',
    es: 'Spanish',
    hi: 'Hindi',
    ar: 'Arabic',
    bn: 'Bengali',
    pt: 'Portuguese',
    ru: 'Russian',
    ja: 'Japanese',
    fr: 'French',
    de: 'German',
    ko: 'Korean',
    it: 'Italian',
};

type GeminiBackend = 'vertex' | 'api_key';

function getImageGenerationConfig(resolution: Resolution, backend: GeminiBackend) {
    const config: {
        temperature: number;
        topP: number;
        maxOutputTokens: number;
        responseModalities: Array<'TEXT' | 'IMAGE'>;
        imageConfig?: {
            aspectRatio: '2:3';
            imageSize: string;
            outputMimeType: 'image/png';
        };
    } = {
        temperature: 1,
        topP: 0.95,
        maxOutputTokens: 32768,
        responseModalities: ['TEXT', 'IMAGE'],
    };

    if (backend === 'vertex') {
        config.imageConfig = {
            aspectRatio: '2:3',
            imageSize: IMAGE_SIZE_MAP[resolution],
            outputMimeType: 'image/png',
        };
    }

    return config;
}

function getImageGenAI(): { client: GoogleGenAI; backend: GeminiBackend } {
    const credentialsPath = resolveCredentialsPath();

    if (process.env.GOOGLE_CLOUD_PROJECT) {
        if (!credentialsPath || hasCredentialsFile(credentialsPath)) {
            return { client: getGenAI(), backend: 'vertex' };
        }

        if (process.env.GEMINI_API_KEY) {
            logger.warn(
                `GOOGLE_APPLICATION_CREDENTIALS missing at ${credentialsPath}. ` +
                'Falling back to GEMINI_API_KEY for Gemini calls.'
            );
            return { client: getTextGenAI(), backend: 'api_key' };
        }

        throw new Error(
            `Gemini/Vertex AI credentials file not found at ${credentialsPath}. ` +
            'Set GOOGLE_APPLICATION_CREDENTIALS to a valid service account JSON path or configure GEMINI_API_KEY.'
        );
    }

    if (process.env.GEMINI_API_KEY) {
        return { client: getTextGenAI(), backend: 'api_key' };
    }

    throw new Error(
        'Gemini API not configured. Set GEMINI_API_KEY or GOOGLE_CLOUD_PROJECT to enable Gemini calls.'
    );
}

// Error classification for intelligent retry
function classifyError(error: unknown): 'rate_limit' | 'transient' | 'permanent' {
    const errorObj = error as { status?: number; code?: number; statusCode?: number; message?: string } | null;
    const statusCode = errorObj?.status || errorObj?.code || errorObj?.statusCode;
    const message = (errorObj?.message || '').toLowerCase();

    // Rate limit errors - always retry
    if (statusCode === 429 || statusCode === 503 ||
        message.includes('resource_exhausted') ||
        message.includes('rate limit') ||
        message.includes('quota exceeded')) {
        return 'rate_limit';
    }

    // Transient errors - worth retrying
    if (statusCode === 500 || statusCode === 502 || statusCode === 504 ||
        message.includes('timeout') ||
        message.includes('connection') ||
        message.includes('network') ||
        message.includes('unavailable') ||
        message.includes('internal error') ||
        message.includes('temporarily') ||
        message.includes('overloaded') ||
        message.includes('try again') ||
        message.includes('deadline exceeded') ||
        message.includes('socket hang up') ||
        message.includes('econnreset') ||
        message.includes('econnrefused')) {
        return 'transient';
    }

    // Permanent errors - don't retry
    return 'permanent';
}

// Add jitter to prevent thundering herd
function addJitter(delay: number, jitterPercent: number = 0.3): number {
    const jitter = delay * jitterPercent * (Math.random() * 2 - 1);
    return Math.max(500, delay + jitter);
}

// Helper: Intelligent retry with exponential backoff and jitter
async function withRetry<T>(
    fn: () => Promise<T>,
    options: {
        maxRetries?: number;
        baseDelay?: number;
        maxDelay?: number;
        context?: string;
    } = {}
): Promise<T> {
    const { maxRetries = 5, baseDelay = 2000, maxDelay = 30000, context = 'API call' } = options;
    let lastError: unknown;
    let consecutiveRateLimits = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const result = await fn();
            if (attempt > 0) {
                logger.info(`${context} succeeded on attempt ${attempt + 1}`);
            }
            return result;
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            lastError = error;
            const errorType = classifyError(error);

            if (errorType === 'permanent') {
                logger.error(`${context} failed with permanent error`, errorMessage);
                throw error;
            }

            if (attempt >= maxRetries) {
                logger.error(`${context} failed after ${maxRetries + 1} attempts`, errorMessage);
                break;
            }

            // Calculate delay with exponential backoff and jitter
            let delay: number;
            if (errorType === 'rate_limit') {
                consecutiveRateLimits++;
                // Longer delays for rate limits, with increasing severity
                delay = Math.min(baseDelay * Math.pow(2, attempt + consecutiveRateLimits), maxDelay);
            } else {
                // Shorter delays for transient errors
                delay = Math.min(baseDelay * Math.pow(1.5, attempt), maxDelay);
            }

            delay = addJitter(delay);

            const emoji = errorType === 'rate_limit' ? '⏳' : '🔄';
            logger.warn(
                `${emoji} ${context}: ${errorType} error, retrying in ${(delay / 1000).toFixed(1)}s (attempt ${attempt + 1}/${maxRetries + 1})`,
                errorMessage.slice(0, 100)
            );

            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw lastError;

}

// Helper: Extract image from response

function extractImageFromResponse(response: unknown): string {
    const result = response as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }> };
    const parts = result?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
        if (part.inlineData?.data) {
            return part.inlineData.data;
        }
    }
    throw new Error('No image in response');
}

// Helper: Get model based on resolution and AI model preference
function getModel(resolution: Resolution, aiModel?: 'FLASH' | 'PRO'): string {
    // If aiModel is explicitly PRO, use pro model
    if (aiModel === 'PRO') {
        return GEMINI_PRO_MODEL;
    }
    // Otherwise, base on resolution (HD+ and 4K always use pro)
    const isPro = resolution === 'HD_PLUS' || resolution === 'FOUR_K';
    return isPro ? GEMINI_PRO_MODEL : GEMINI_FLASH_MODEL;
}

/**
 * Colorize a manga page.
 * 
 * RECURSION SAFETY: This function may recurse once to fallback from Pro to Flash model.
 * The fallbackAttempted flag guarantees recursion terminates after at most one retry.
 */
export async function colorizePage(
    imageBase64: string,
    style: ColorStyle,
    customPrompt?: string,
    resolution: Resolution = 'HD',
    aiModel?: 'FLASH' | 'PRO',
    fallbackAttempted: boolean = false,
    referenceImages?: Array<{ characterName: string; base64: string; mimeType: string }>
): Promise<string> {
    // F1 FIX: Always use base style prompt, then append customPrompt (which contains character profiles)
    // Previously: customPrompt replaced the style prompt only for CUSTOM style
    // Now: customPrompt containing character profiles is ALWAYS appended
    const baseStylePrompt = STYLE_PROMPTS[style];
    const enhancedPrompt = customPrompt
        ? `${baseStylePrompt}\n\n${customPrompt}`
        : baseStylePrompt;

    logger.debug('[GEMINI] Style', style);
    logger.debug('[GEMINI] Has customPrompt (character profiles)', !!customPrompt);
    logger.debug('[GEMINI] Reference images', referenceImages?.length || 0);
    if (customPrompt) {
        logger.debug('[GEMINI] Profile prompt length', customPrompt.length);
    }

    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution, aiModel);
    const { client, backend } = getImageGenAI();

    // Build reference images section for prompt
    const refImagePrompt = referenceImages && referenceImages.length > 0
        ? `\n\nREFERENCE IMAGES (use these to identify characters):\n${referenceImages.map(r => `- ${r.characterName}: see attached reference image`).join('\n')}`
        : '';

    const prompt = `Colorize this manga page. Style: ${enhancedPrompt}.${refImagePrompt}
- Preserve original line art exactly
- Aspect ratio: 2:3 (portrait manga page)
- Resolution: ${resConfig.width}x${resConfig.height}
Generate and return the colorized image.`;

    logger.info(`Colorizing with ${targetModel} at ${IMAGE_SIZE_MAP[resolution]} (resolution=${resolution}, aiModel=${aiModel})`);

    // Build parts array: prompt text + reference images + manga page
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        { text: prompt },
    ];

    // Add reference images BEFORE the manga page so AI sees them first
    if (referenceImages && referenceImages.length > 0) {
        for (const ref of referenceImages) {
            parts.push({ inlineData: { mimeType: ref.mimeType, data: ref.base64 } });
        }
        logger.debug(`[GEMINI] Added ${referenceImages.length} reference images to prompt`);
    }

    // Add the manga page to colorize LAST
    parts.push({ inlineData: { mimeType: detectMimeType(imageBase64), data: imageBase64 } });

    try {
        const response = await withRetry(
            () => withGeminiSlot(() => client.models.generateContent({
                model: targetModel,
                config: getImageGenerationConfig(resolution, backend),
                contents: [{ role: 'user', parts }],
            })),
            { context: `Colorize (${targetModel})` }
        );

        logger.info('Colorization complete');
        return extractImageFromResponse(response);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Error colorizing', errorMessage);

        // RECURSION GUARD: Only attempt fallback once
        if (!fallbackAttempted && targetModel === GEMINI_PRO_MODEL) {
            logger.warn('Fallback to standard model (Flash)...');
            return colorizePage(imageBase64, style, customPrompt, 'HD', 'FLASH', true, referenceImages);
        }

        // If fallback was already attempted or not applicable, throw
        throw error;
    }
}

/**
 * Translate text in a manga page.
 * 
 * RECURSION SAFETY: This function may recurse once to fallback from Pro to Flash model.
 * The fallbackAttempted flag guarantees recursion terminates after at most one retry.
 */
export async function translatePage(
    imageBase64: string,
    targetLang: string,
    resolution: Resolution = 'HD',
    aiModel?: 'FLASH' | 'PRO',
    fallbackAttempted: boolean = false
): Promise<string> {
    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution, aiModel);
    const targetLanguage = LANGUAGE_NAMES[targetLang] || targetLang || 'English';
    const { client, backend } = getImageGenAI();

    const prompt = `Translate this manga page to ${targetLanguage}.
- Replace ALL text in speech bubbles with ${targetLanguage} translation
- Translate sound effects while keeping stylistic integration
- Preserve the exact art style and panel layout
- Aspect ratio: 2:3 (portrait manga page)
- Resolution: ${resConfig.width}x${resConfig.height}
Generate and return the translated manga page.`;

    logger.info(`Translating to ${targetLanguage} with ${targetModel}`);

    try {
        const response = await withRetry(
            () => withGeminiSlot(() => client.models.generateContent({
                model: targetModel,
                config: getImageGenerationConfig(resolution, backend),
                contents: [{
                    role: 'user',
                    parts: [
                        { text: prompt },
                        { inlineData: { mimeType: detectMimeType(imageBase64), data: imageBase64 } },
                    ],
                }],
            })),
            { context: `Translate to ${targetLanguage} (${targetModel})` }
        );

        logger.info('Translation complete');
        return extractImageFromResponse(response);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Error translating', errorMessage);

        // RECURSION GUARD: Only attempt fallback once
        if (!fallbackAttempted && targetModel === GEMINI_PRO_MODEL) {
            logger.warn('Fallback to standard model (Flash)...');
            return translatePage(imageBase64, targetLang, 'HD', 'FLASH', true);
        }

        // If fallback was already attempted or not applicable, throw
        throw error;
    }
}

/**
 * Colorize AND translate in one operation.
 * 
 * RECURSION SAFETY: This function may recurse once to fallback from Pro to Flash model.
 * The fallbackAttempted flag guarantees recursion terminates after at most one retry.
 */
export async function colorizeAndTranslatePage(
    imageBase64: string,
    style: ColorStyle,
    customPrompt: string | undefined,
    targetLang: string,
    resolution: Resolution = 'HD',
    aiModel?: 'FLASH' | 'PRO',
    fallbackAttempted: boolean = false,
    referenceImages?: Array<{ characterName: string; base64: string; mimeType: string }>
): Promise<string> {
    // F1 FIX: Always append customPrompt (character profiles) to style, not just for CUSTOM
    const baseStylePrompt = STYLE_PROMPTS[style];
    const enhancedPrompt = customPrompt
        ? `${baseStylePrompt}\n\n${customPrompt}`
        : baseStylePrompt;

    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution, aiModel);
    const targetLanguage = LANGUAGE_NAMES[targetLang] || targetLang || 'English';
    const { client, backend } = getImageGenAI();

    // Build reference images section for prompt
    const refImagePrompt = referenceImages && referenceImages.length > 0
        ? `\n\nREFERENCE IMAGES (use these to identify characters):\n${referenceImages.map(r => `- ${r.characterName}: see attached reference image`).join('\n')}`
        : '';

    const prompt = `Colorize AND translate this manga page.

COLORING: ${enhancedPrompt}${refImagePrompt}
- Apply vibrant colors, appropriate skin tones, colored backgrounds

TRANSLATION to ${targetLanguage}:
- Replace ALL text with ${targetLanguage} translation
- Translate sound effects, match font style to emotion

GENERAL: Preserve line art, panel layout. Aspect ratio: 2:3 (portrait manga page). Resolution: ${resConfig.width}x${resConfig.height}

Generate the colorized + translated manga page.`;

    logger.info(`Colorizing + Translating with ${targetModel}`);
    logger.debug(`[GEMINI_CT] Reference images: ${referenceImages?.length || 0}`);

    // Build parts array: prompt text + reference images + manga page
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        { text: prompt },
    ];

    // Add reference images BEFORE the manga page
    if (referenceImages && referenceImages.length > 0) {
        for (const ref of referenceImages) {
            parts.push({ inlineData: { mimeType: ref.mimeType, data: ref.base64 } });
        }
    }

    // Add the manga page to colorize LAST
    parts.push({ inlineData: { mimeType: detectMimeType(imageBase64), data: imageBase64 } });

    try {
        const response = await withRetry(
            () => withGeminiSlot(() => client.models.generateContent({
                model: targetModel,
                config: getImageGenerationConfig(resolution, backend),
                contents: [{ role: 'user', parts }],
            })),
            { context: `Colorize+Translate (${targetModel})` }
        );

        logger.info('Colorization + Translation complete');
        return extractImageFromResponse(response);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Error processing', errorMessage);

        // RECURSION GUARD: Only attempt fallback once
        if (!fallbackAttempted && targetModel === GEMINI_PRO_MODEL) {
            logger.warn('Fallback to standard model (Flash)...');
            return colorizeAndTranslatePage(imageBase64, style, customPrompt, targetLang, 'HD', 'FLASH', true, referenceImages);
        }

        // If fallback was already attempted or not applicable, throw
        throw error;
    }
}
