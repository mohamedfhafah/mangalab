import { GoogleGenAI } from '@google/genai';
import { ColorStyle, Resolution } from '@/types';

// Initialize Google Gen AI client with Vertex AI
const genAI = new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT,
    location: 'global',
    apiVersion: 'v1beta1',
});

// Models
const GEMINI_3_PRO_MODEL = 'gemini-3-pro-image-preview'; // Pro+ tier (HD+/4K)
const GEMINI_2_5_FLASH_MODEL = 'gemini-2.5-flash-image'; // Standard tier (HD)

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
function classifyError(error: any): 'rate_limit' | 'transient' | 'permanent' {
    const statusCode = error?.status || error?.code || error?.statusCode;
    const message = error?.message?.toLowerCase() || '';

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
    let lastError: Error | undefined;
    let consecutiveRateLimits = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const result = await fn();
            if (attempt > 0) {
                console.log(`✅ ${context} succeeded on attempt ${attempt + 1}`);
            }
            return result;
        } catch (error: any) {
            lastError = error;
            const errorType = classifyError(error);

            if (errorType === 'permanent') {
                console.error(`❌ ${context} failed with permanent error:`, error?.message);
                throw error;
            }

            if (attempt >= maxRetries) {
                console.error(`❌ ${context} failed after ${maxRetries + 1} attempts:`, error?.message);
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
            console.log(`   Error: ${error?.message?.slice(0, 100)}`);

            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw lastError;

}

// Helper: Extract image from response
function extractImageFromResponse(response: any): string {
    const parts = response?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
        if (part.inlineData?.data) {
            return part.inlineData.data;
        }
    }
    throw new Error('No image in response');
}

// Helper: Get model based on resolution
function getModel(resolution: Resolution): string {
    const isPro = resolution === 'HD_PLUS' || resolution === 'FOUR_K';
    return isPro ? GEMINI_3_PRO_MODEL : GEMINI_2_5_FLASH_MODEL;
}

// Colorize a manga page
export async function colorizePage(
    imageBase64: string,
    style: ColorStyle,
    customPrompt?: string,
    resolution: Resolution = 'HD'
): Promise<string> {
    const stylePrompt = style === 'CUSTOM' && customPrompt ? customPrompt : STYLE_PROMPTS[style];
    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution);

    const prompt = `Colorize this manga page. Style: ${stylePrompt}.
- Preserve original line art exactly
- Resolution: ${resConfig.width}x${resConfig.height}
Generate and return the colorized image.`;

    console.log(`🎨 Colorizing with ${targetModel} at ${IMAGE_SIZE_MAP[resolution]}`);

    try {
        const response = await withRetry(
            () => genAI.models.generateContent({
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
    } catch (error: any) {
        console.error('❌ Error colorizing:', error?.message || error);
        if (targetModel === GEMINI_3_PRO_MODEL) {
            console.log('⚠️ Fallback to standard model...');
            return colorizePage(imageBase64, style, customPrompt, 'HD');
        }
        throw error;
    }
}

// Translate text in a manga page
export async function translatePage(
    imageBase64: string,
    targetLang: string,
    resolution: Resolution = 'HD'
): Promise<string> {
    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution);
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
            () => genAI.models.generateContent({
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
    } catch (error: any) {
        console.error('❌ Error translating:', error?.message || error);
        if (targetModel === GEMINI_3_PRO_MODEL) {
            console.log('⚠️ Fallback to standard model...');
            return translatePage(imageBase64, targetLang, 'HD');
        }
        throw error;
    }
}

// Colorize AND translate in one operation
export async function colorizeAndTranslatePage(
    imageBase64: string,
    style: ColorStyle,
    customPrompt: string | undefined,
    targetLang: string,
    resolution: Resolution = 'HD'
): Promise<string> {
    const stylePrompt = style === 'CUSTOM' && customPrompt ? customPrompt : STYLE_PROMPTS[style];
    const resConfig = RESOLUTION_CONFIG[resolution];
    const targetModel = getModel(resolution);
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
            () => genAI.models.generateContent({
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
    } catch (error: any) {
        console.error('❌ Error processing:', error?.message || error);
        if (targetModel === GEMINI_3_PRO_MODEL) {
            console.log('⚠️ Fallback to standard model...');
            return colorizeAndTranslatePage(imageBase64, style, customPrompt, targetLang, 'HD');
        }
        throw error;
    }
}
