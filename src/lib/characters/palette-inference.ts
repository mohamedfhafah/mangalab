import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { getVisionGenAI } from '@/lib/ai/gemini';
import { getFileAsBase64 } from '@/lib/storage';
import { detectMimeType, extractJsonObject, withRetry, withVisionSlot } from '@/lib/ai/character-detection/support';
import { DEFAULT_COLOR, DEFAULT_SKIN_TONE, normalizeColorInput, normalizeOutfits } from '@/lib/characters/character-profile';

const logger = createLogger('palette-inference');

const IMAGE_ANALYSIS_MODEL = 'gemini-3-flash-preview';
const MIN_CONFIDENCE = (() => {
    const value = Number(process.env.PALETTE_INFERENCE_CONFIDENCE);
    if (Number.isFinite(value) && value > 0) return value;
    return 0.6;
})();

const PaletteAnalysisSchema = z.object({
    hairColor: z.string().nullable().optional(),
    eyeColor: z.string().nullable().optional(),
    skinTone: z.string().nullable().optional(),
    outfits: z.array(z.object({
        name: z.string().nullable().optional(),
        primary: z.string().nullable().optional(),
        secondary: z.string().nullable().optional(),
    })).nullable().optional(),
    confidence: z.number().min(0).max(1).optional().nullable(),
});

type PaletteCandidate = {
    seriesCharacterId: string;
    variantId: string | null;
    characterName: string;
    variantName: string | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits: Array<{ name: string; primary: string; secondary?: string }>;
    confidence: number;
    source: string;
    referenceAssetId: string;
    referenceAssetUrl: string;
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

async function analyzeReferenceImage(imageUrl: string): Promise<z.infer<typeof PaletteAnalysisSchema> | null> {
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
                'Palette inference',
                logger
            )
        );

        const text = result.text || '';
        const jsonStr = extractJsonObject(text);
        const parsed = PaletteAnalysisSchema.safeParse(JSON.parse(jsonStr));
        if (!parsed.success) {
            logger.warn('Palette inference validation failed', parsed.error.issues);
            return null;
        }

        return parsed.data;
    } catch (error) {
        logger.warn('Palette inference failed', error);
        return null;
    }
}

export async function inferPaletteCandidatesForSeries(seriesId: string): Promise<PaletteCandidate[]> {
    const assets = await prisma.referenceAsset.findMany({
        where: {
            seriesId,
            OR: [
                { seriesCharacterId: { not: null } },
                { variantId: { not: null } },
            ],
        },
        include: {
            seriesCharacter: { select: { name: true } },
            variant: { select: { name: true } },
        },
    });

    const candidateMap = new Map<string, PaletteCandidate>();

    for (const asset of assets) {
        const targetCharacterId = asset.seriesCharacterId ?? asset.variant?.seriesCharacterId;
        if (!targetCharacterId) continue;

        const analysis = await analyzeReferenceImage(asset.imageUrl);
        if (!analysis || analysis.confidence === null || analysis.confidence === undefined) continue;
        if (analysis.confidence < MIN_CONFIDENCE) continue;

        const confidence = clamp(analysis.confidence * (asset.confidence ?? 1), 0, 1);
        const hairColor = normalizeColorInput(analysis.hairColor ?? undefined, DEFAULT_COLOR);
        const eyeColor = normalizeColorInput(analysis.eyeColor ?? undefined, DEFAULT_COLOR);
        const skinTone = normalizeColorInput(analysis.skinTone ?? undefined, DEFAULT_SKIN_TONE);
        const outfits = normalizeOutfits(analysis.outfits ?? undefined);

        const key = `${targetCharacterId}:${asset.variantId ?? 'base'}`;
        const candidate: PaletteCandidate = {
            seriesCharacterId: targetCharacterId,
            variantId: asset.variantId ?? null,
            characterName: asset.seriesCharacter?.name ?? 'Unknown',
            variantName: asset.variant?.name ?? null,
            hairColor,
            eyeColor,
            skinTone,
            outfits,
            confidence,
            source: 'reference-asset',
            referenceAssetId: asset.id,
            referenceAssetUrl: asset.imageUrl,
        };

        const existing = candidateMap.get(key);
        if (!existing || candidate.confidence > existing.confidence) {
            candidateMap.set(key, candidate);
        }
    }

    return Array.from(candidateMap.values());
}

export async function confirmPalette(params: {
    seriesCharacterId?: string | null;
    variantId?: string | null;
    hairColor: string;
    eyeColor: string;
    skinTone: string;
    outfits?: unknown;
    confidence?: number | null;
    source?: string;
    meta?: Record<string, unknown> | null;
}) {
    if (!params.seriesCharacterId && !params.variantId) {
        throw new Error('Palette must belong to a series character or variant.');
    }

    return prisma.characterPalette.create({
        data: {
            seriesCharacterId: params.seriesCharacterId ?? null,
            variantId: params.variantId ?? null,
            hairColor: normalizeColorInput(params.hairColor, DEFAULT_COLOR),
            eyeColor: normalizeColorInput(params.eyeColor, DEFAULT_COLOR),
            skinTone: normalizeColorInput(params.skinTone, DEFAULT_SKIN_TONE),
            outfits: normalizeOutfits(params.outfits),
            confidence: typeof params.confidence === 'number' ? params.confidence : null,
            source: params.source ?? 'user-confirmed',
            meta: params.meta ?? null,
        },
    });
}
