/**
 * Page Analysis Utilities
 * Uses Gemini Vision to analyze manga pages
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { createLogger } from '@/lib/utils/logger';
import { detectImageMimeFromBase64 } from '@/lib/utils/image-mime';

// Lazy-initialized Gemini client
let genAI: GoogleGenerativeAI | null = null;
const logger = createLogger('analysis');

function getGenAI(): GoogleGenerativeAI {
    if (!genAI) {
        if (!process.env.GEMINI_API_KEY) {
            throw new Error(
                'Gemini API not configured. Set GEMINI_API_KEY in .env to enable page analysis.'
            );
        }
        genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    }
    return genAI;
}

export interface PageAnalysisResult {
    isBlankPage: boolean;
    isMangaPage: boolean;
    hasText: boolean;
    textLanguage: string | null;
    confidence: number;
    description: string;
}

/**
 * Analyze a manga page using Gemini Vision
 */
export async function analyzePage(imageBase64: string): Promise<PageAnalysisResult> {
    const model = getGenAI().getGenerativeModel({ model: 'gemini-3-flash-preview' });
    const mimeType = detectImageMimeFromBase64(imageBase64) || 'image/png';

    const prompt = `Analyze this image and respond in JSON format only with these fields:
{
  "isBlankPage": boolean (true if page is mostly blank/white/empty),
  "isMangaPage": boolean (true if this appears to be a manga/comic page),
  "hasText": boolean (true if there is readable text in speech bubbles or captions),
  "textLanguage": string or null (detected language of text: "ja" for Japanese, "en" for English, etc.),
  "confidence": number (0-1 confidence in analysis),
  "description": string (brief description of page content)
}

Only respond with the JSON object, no other text.`;

    try {
        const result = await model.generateContent([
            prompt,
            {
                inlineData: {
                    mimeType,
                    data: imageBase64,
                },
            },
        ]);

        const text = result.response.text();

        // Parse JSON from response
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON found in response');
        }

        const analysis = JSON.parse(jsonMatch[0]) as PageAnalysisResult;
        return analysis;
    } catch (error) {
        logger.error('Page analysis error', error);
        // Return default values on error
        return {
            isBlankPage: false,
            isMangaPage: true,
            hasText: false,
            textLanguage: null,
            confidence: 0.5,
            description: 'Analysis failed',
        };
    }
}

/**
 * Batch analyze multiple pages
 */
export async function analyzePages(
    imagesBase64: string[],
    onProgress?: (current: number, total: number) => void
): Promise<PageAnalysisResult[]> {
    const results: PageAnalysisResult[] = [];

    for (let i = 0; i < imagesBase64.length; i++) {
        const result = await analyzePage(imagesBase64[i]);
        results.push(result);

        if (onProgress) {
            onProgress(i + 1, imagesBase64.length);
        }

        // Small delay to avoid rate limiting
        if (i < imagesBase64.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }

    return results;
}

/**
 * Filter out blank and non-manga pages
 */
export function filterValidPages<T extends { analysis?: PageAnalysisResult }>(
    pages: T[]
): T[] {
    return pages.filter(page => {
        if (!page.analysis) return true;
        return !page.analysis.isBlankPage && page.analysis.isMangaPage;
    });
}

/**
 * Convert blob to base64
 */
export async function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64 = reader.result as string;
            // Remove data URL prefix
            const base64Data = base64.split(',')[1];
            resolve(base64Data);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

/**
 * Convert file to base64
 */
export async function fileToBase64(file: File): Promise<string> {
    return blobToBase64(file);
}
