import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { findSeriesCharacterCandidates } from '@/lib/characters/candidate-retrieval';
import { scoreOcrMatch } from '@/lib/characters/ocr';
import { DEFAULT_EMBEDDING_MODEL_V1, DEFAULT_EMBEDDING_MODEL_V2 } from '@/lib/characters/embedding-extraction';

const logger = createLogger('appearance-matching');

export type MatchSignals = {
    visual?: number;
    ocr?: number;
    context?: number;
};

export type MatchingWeights = {
    visual: number;
    ocr: number;
    context: number;
};

export type MatchingThresholds = {
    match: number;
    review: number;
};

export const DEFAULT_MATCH_WEIGHTS: MatchingWeights = {
    visual: 0.7,
    ocr: 0.2,
    context: 0.1,
};

export const DEFAULT_MATCH_THRESHOLDS: MatchingThresholds = {
    match: 0.75,
    review: 0.55,
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const toVector = (values: unknown): number[] => {
    if (!Array.isArray(values)) return [];
    return values.map((value) => Number(value));
};

export function computeMatchConfidence(signals: MatchSignals, weights: MatchingWeights = DEFAULT_MATCH_WEIGHTS): number {
    const entries: Array<{ signal: number; weight: number }> = [];

    if (typeof signals.visual === 'number') entries.push({ signal: signals.visual, weight: weights.visual });
    if (typeof signals.ocr === 'number') entries.push({ signal: signals.ocr, weight: weights.ocr });
    if (typeof signals.context === 'number') entries.push({ signal: signals.context, weight: weights.context });

    const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
    if (totalWeight <= 0 || entries.length === 0) return 0;

    const weighted = entries.reduce((sum, entry) => sum + (entry.signal * entry.weight), 0) / totalWeight;
    return clamp(weighted, 0, 1);
}

export function resolveMatchingConfig(env: NodeJS.ProcessEnv = process.env): {
    weights: MatchingWeights;
    thresholds: MatchingThresholds;
} {
    const parseValue = (value: string | undefined, fallback: number): number => {
        if (!value) return fallback;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : fallback;
    };

    const weights = {
        visual: parseValue(env.CHARACTER_MATCH_WEIGHT_VISUAL, DEFAULT_MATCH_WEIGHTS.visual),
        ocr: parseValue(env.CHARACTER_MATCH_WEIGHT_OCR, DEFAULT_MATCH_WEIGHTS.ocr),
        context: parseValue(env.CHARACTER_MATCH_WEIGHT_CONTEXT, DEFAULT_MATCH_WEIGHTS.context),
    };

    const thresholds = {
        match: clamp(parseValue(env.CHARACTER_MATCH_THRESHOLD, DEFAULT_MATCH_THRESHOLDS.match), 0, 1),
        review: clamp(parseValue(env.CHARACTER_REVIEW_THRESHOLD, DEFAULT_MATCH_THRESHOLDS.review), 0, 1),
    };

    return { weights, thresholds };
}

export async function matchAppearancesForPage(pageId: string, limit = 5): Promise<number> {
    const page = await prisma.page.findUnique({
        where: { id: pageId },
        select: { project: { select: { seriesId: true } } },
    });

    const seriesId = page?.project.seriesId;
    if (!seriesId) return 0;

    const appearances = await prisma.characterAppearance.findMany({
        where: {
            panel: { pageId },
            embeddingId: { not: null },
            status: { in: ['UNKNOWN', 'REVIEW'] },
        },
        include: { embedding: true, evidence: true },
    });

    if (appearances.length === 0) return 0;

    const { weights, thresholds } = resolveMatchingConfig();
    let updatedCount = 0;

    for (const appearance of appearances) {
        const embedding = appearance.embedding;
        if (!embedding) continue;

        let values = toVector(embedding.values);
        if (values.length === 0) continue;

        let model = embedding.model;
        let candidates = await findSeriesCharacterCandidates({
            seriesId,
            values,
            model,
            limit,
        });
        let usedFallback = false;

        if (candidates.length === 0 && model === DEFAULT_EMBEDDING_MODEL_V2) {
            const fallbackEmbedding = await prisma.embedding.findFirst({
                where: {
                    entityType: 'appearance',
                    entityId: appearance.id,
                    model: DEFAULT_EMBEDDING_MODEL_V1,
                },
                select: { model: true, values: true },
            });
            if (fallbackEmbedding) {
                const fallbackValues = toVector(fallbackEmbedding.values);
                if (fallbackValues.length > 0) {
                    values = fallbackValues;
                    model = fallbackEmbedding.model;
                    candidates = await findSeriesCharacterCandidates({
                        seriesId,
                        values,
                        model,
                        limit,
                    });
                    usedFallback = true;
                }
            }
        }

        if (candidates.length === 0) continue;

        const top = candidates[0];
        const second = candidates[1];
        const visualScore = clamp(top.score, 0, 1);
        const margin = clamp(visualScore - (second?.score ?? 0), 0, 1);

        const candidateIds = candidates.map(candidate => candidate.seriesCharacterId);
        const candidateDetails = await prisma.seriesCharacter.findMany({
            where: { id: { in: candidateIds } },
            select: { id: true, name: true, aliases: true },
        });
        const detailMap = new Map(candidateDetails.map(detail => [detail.id, detail]));

        const ocrText = appearance.evidence?.ocrText ?? null;
        const ocrScore = ocrText && detailMap.has(top.seriesCharacterId)
            ? scoreOcrMatch(ocrText, detailMap.get(top.seriesCharacterId)!)
            : undefined;

        const signals: MatchSignals = {
            visual: visualScore,
            context: margin,
            ...(ocrScore === undefined ? {} : { ocr: ocrScore }),
        };

        const confidence = computeMatchConfidence(signals, weights);
        let status: 'MATCHED' | 'REVIEW' | 'UNKNOWN' = 'UNKNOWN';
        if (confidence >= thresholds.match) {
            status = 'MATCHED';
        } else if (confidence >= thresholds.review) {
            status = 'REVIEW';
        }

        const seriesCharacterId = status === 'UNKNOWN' ? null : top.seriesCharacterId;

        const existingCues = (appearance.evidence?.cues && typeof appearance.evidence.cues === 'object')
            ? appearance.evidence.cues
            : {};
        const existingContext = (appearance.evidence?.context && typeof appearance.evidence.context === 'object')
            ? appearance.evidence.context
            : {};

        await prisma.$transaction([
            prisma.characterAppearance.update({
                where: { id: appearance.id },
                data: {
                    status,
                    seriesCharacterId,
                    confidence,
                },
            }),
            prisma.appearanceEvidence.upsert({
                where: { appearanceId: appearance.id },
                create: {
                    appearanceId: appearance.id,
                    ocrText,
                    cues: {
                        ...existingCues,
                        weights,
                        signals,
                    },
                    similarity: {
                        topCandidate: top.seriesCharacterId,
                        topScore: top.score,
                        margin,
                        candidates,
                    },
                    context: {
                        ...existingContext,
                        model,
                        fallbackModel: usedFallback ? embedding.model : undefined,
                        appearanceId: appearance.id,
                    },
                },
                update: {
                    ocrText,
                    cues: {
                        ...existingCues,
                        weights,
                        signals,
                    },
                    similarity: {
                        topCandidate: top.seriesCharacterId,
                        topScore: top.score,
                        margin,
                        candidates,
                    },
                    context: {
                        ...existingContext,
                        model,
                        fallbackModel: usedFallback ? embedding.model : undefined,
                        appearanceId: appearance.id,
                    },
                },
            }),
        ]);

        updatedCount += 1;
    }

    if (updatedCount > 0) {
        logger.debug(`Matched ${updatedCount} appearances for page ${pageId}`);
    }

    return updatedCount;
}
