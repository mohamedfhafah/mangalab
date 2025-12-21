import { GoogleGenAI } from '@google/genai';
import { ColorStyle, Resolution } from '@/types';

// Lazy-initialized Google Gen AI client with Vertex AI
let genAI: GoogleGenAI | null = null;

function getGenAI(): GoogleGenAI {
    if (!genAI) {
        // Check required environment variables
        if (!process.env.GOOGLE_CLOUD_PROJECT) {
            throw new Error(
                'Gemini/Vertex AI not configured. Set GOOGLE_CLOUD_PROJECT in .env and ensure GOOGLE_APPLICATION_CREDENTIALS points to your service account JSON file.'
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

// Models - Configurable via environment variables for easy updates
const GEMINI_3_PRO_MODEL = process.env.GEMINI_PRO_MODEL_NAME || 'gemini-3-pro-image-preview'; // Pro+ tier (HD+/4K)
const GEMINI_2_5_FLASH_MODEL = process.env.GEMINI_FLASH_MODEL_NAME || 'gemini-2.5-flash-image'; // Standard tier (HD)

// Resolution to pixel size mapping
const RESOLUTION_CONFIG = {
    HD: { width: 1920, height: 1080 },
    HD_PLUS: { width: 2560, height: 1440 },
    FOUR_K: { width: 3840, height: 2160 },
} as const;

// Resolution to API imageSize mapping
const IMAGE_SIZE_MAP: Record<Resolution, string> = {
    HD: '1K',
    HD_PLUS: '2K',
    FOUR_K: '4K',
};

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

// Helper: Get generation config for image output
function getImageGenerationConfig(resolution: Resolution) {
    return {
        temperature: 1,
        topP: 0.95,
        maxOutputTokens: 32768,
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: {
            aspectRatio: '2:3',
            imageSize: IMAGE_SIZE_MAP[resolution],
            outputMimeType: 'image/png',
        },
    };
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
                console.log(`✅ ${context} succeeded on attempt ${attempt + 1}`);
            }
            return result;
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            lastError = error;
            const errorType = classifyError(error);

            if (errorType === 'permanent') {
                console.error(`❌ ${context} failed with permanent error:`, errorMessage);
                throw error;
            }

            if (attempt >= maxRetries) {
                console.error(`❌ ${context} failed after ${maxRetries + 1} attempts:`, errorMessage);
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
            console.log(`${emoji} ${context}: ${errorType} error, retrying in ${(delay / 1000).toFixed(1)}s (attempt ${attempt + 1}/${maxRetries + 1})`);
            console.log(`   Error: ${errorMessage.slice(0, 100)}`);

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
        return GEMINI_3_PRO_MODEL;
    }
    // Otherwise, base on resolution (HD+ and 4K always use pro)
    const isPro = resolution === 'HD_PLUS' || resolution === 'FOUR_K';
    return isPro ? GEMINI_3_PRO_MODEL : GEMINI_2_5_FLASH_MODEL;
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
    fallbackAttempted: boolean = false
): Promise<string> {
    const stylePrompt = style === 'CUSTOM' && customPrompt ? customPrompt : STYLE_PROMPTS[style];
    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution, aiModel);

    const prompt = `Colorize this manga page. Style: ${stylePrompt}.
- Preserve original line art exactly
- Resolution: ${resConfig.width}x${resConfig.height}
Generate and return the colorized image.`;

    console.log(`🎨 Colorizing with ${targetModel} at ${IMAGE_SIZE_MAP[resolution]} (resolution=${resolution}, aiModel=${aiModel})`);

    try {
        const response = await withRetry(
            () => getGenAI().models.generateContent({
                model: targetModel,
                config: getImageGenerationConfig(resolution),
                contents: [{
                    role: 'user',
                    parts: [
                        { text: prompt },
                        { inlineData: { mimeType: 'image/png', data: imageBase64 } },
                    ],
                }],
            }),
            { context: `Colorize (${targetModel})` }
        );

        console.log('✅ Colorization complete');
        return extractImageFromResponse(response);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('❌ Error colorizing:', errorMessage);

        // RECURSION GUARD: Only attempt fallback once
        if (!fallbackAttempted && targetModel === GEMINI_3_PRO_MODEL) {
            console.log('⚠️ Fallback to standard model (Flash)...');
            return colorizePage(imageBase64, style, customPrompt, 'HD', 'FLASH', true);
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
    const targetLanguage = LANGUAGE_NAMES[targetLang] || 'English';

    const prompt = `Translate this manga page to ${targetLanguage}.
- Replace ALL text in speech bubbles with ${targetLanguage} translation
- Translate sound effects while keeping stylistic integration
- Preserve the exact art style and panel layout
- Resolution: ${resConfig.width}x${resConfig.height}
Generate and return the translated manga page.`;

    console.log(`🌐 Translating to ${targetLanguage} with ${targetModel}`);

    try {
        const response = await withRetry(
            () => getGenAI().models.generateContent({
                model: targetModel,
                config: getImageGenerationConfig(resolution),
                contents: [{
                    role: 'user',
                    parts: [
                        { text: prompt },
                        { inlineData: { mimeType: 'image/png', data: imageBase64 } },
                    ],
                }],
            }),
            { context: `Translate to ${targetLanguage} (${targetModel})` }
        );

        console.log('✅ Translation complete');
        return extractImageFromResponse(response);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('❌ Error translating:', errorMessage);

        // RECURSION GUARD: Only attempt fallback once
        if (!fallbackAttempted && targetModel === GEMINI_3_PRO_MODEL) {
            console.log('⚠️ Fallback to standard model (Flash)...');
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
    fallbackAttempted: boolean = false
): Promise<string> {
    const stylePrompt = style === 'CUSTOM' && customPrompt ? customPrompt : STYLE_PROMPTS[style];
    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution, aiModel);
    const targetLanguage = LANGUAGE_NAMES[targetLang] || 'English';

    const prompt = `Colorize AND translate this manga page.

COLORING: ${stylePrompt}
- Apply vibrant colors, appropriate skin tones, colored backgrounds

TRANSLATION to ${targetLanguage}:
- Replace ALL text with ${targetLanguage} translation
- Translate sound effects, match font style to emotion

GENERAL: Preserve line art, panel layout. Resolution: ${resConfig.width}x${resConfig.height}

Generate the colorized + translated manga page.`;

    console.log(`🎨🌐 Colorizing + Translating with ${targetModel}`);

    try {
        const response = await withRetry(
            () => getGenAI().models.generateContent({
                model: targetModel,
                config: getImageGenerationConfig(resolution),
                contents: [{
                    role: 'user',
                    parts: [
                        { text: prompt },
                        { inlineData: { mimeType: 'image/png', data: imageBase64 } },
                    ],
                }],
            }),
            { context: `Colorize+Translate (${targetModel})` }
        );

        console.log('✅ Colorization + Translation complete');
        return extractImageFromResponse(response);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('❌ Error processing:', errorMessage);

        // RECURSION GUARD: Only attempt fallback once
        if (!fallbackAttempted && targetModel === GEMINI_3_PRO_MODEL) {
            console.log('⚠️ Fallback to standard model (Flash)...');
            return colorizeAndTranslatePage(imageBase64, style, customPrompt, targetLang, 'HD', 'FLASH', true);
        }

        // If fallback was already attempted or not applicable, throw
        throw error;
    }
}
