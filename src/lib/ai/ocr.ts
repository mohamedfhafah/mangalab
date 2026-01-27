import { z } from 'zod';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createLogger } from '@/lib/utils/logger';
import { detectImageMimeFromBase64 } from '@/lib/utils/image-mime';

const logger = createLogger('ocr');

let genAI: GoogleGenerativeAI | null = null;

const SpeechBubbleSchema = z.object({
    text: z.string().min(1),
    bbox: z.object({
        x: z.number(),
        y: z.number(),
        width: z.number(),
        height: z.number(),
        unit: z.enum(['ratio']).optional(),
    }),
});

const ResponseSchema = z.object({
    bubbles: z.array(SpeechBubbleSchema),
});

export type SpeechBubble = z.infer<typeof SpeechBubbleSchema>;

function getGenAI(): GoogleGenerativeAI {
    if (!genAI) {
        if (!process.env.GEMINI_API_KEY) {
            throw new Error('Gemini API not configured. Set GEMINI_API_KEY in .env.');
        }
        genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    }
    return genAI;
}

export async function extractSpeechBubbles(imageBase64: string): Promise<SpeechBubble[]> {
    const model = getGenAI().getGenerativeModel({ model: 'gemini-3-flash-preview' });
    const mimeType = detectImageMimeFromBase64(imageBase64) || 'image/png';

    const prompt = `Detect speech bubbles in this manga page and return JSON only:
{
  "bubbles": [
    {
      "text": "text inside bubble",
      "bbox": { "x": 0-1, "y": 0-1, "width": 0-1, "height": 0-1, "unit": "ratio" }
    }
  ]
}

Use normalized 0-1 coordinates relative to the full page. If no bubbles, return { "bubbles": [] }.
Only output the JSON object.`;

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
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON found in OCR response');
        }

        const parsed = ResponseSchema.safeParse(JSON.parse(jsonMatch[0]));
        if (!parsed.success) {
            throw new Error('OCR response validation failed');
        }

        return parsed.data.bubbles;
    } catch (error) {
        logger.error('OCR extraction failed', error);
        return [];
    }
}
