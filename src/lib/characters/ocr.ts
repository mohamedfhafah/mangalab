import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { extractSpeechBubbles, type SpeechBubble } from '@/lib/ai/ocr';

const logger = createLogger('character-ocr');

const DEFAULT_MAX_DISTANCE = 0.35;

type NameCandidate = {
    name: string;
    aliases?: string[];
};

type NormalizedBox = {
    x: number;
    y: number;
    width: number;
    height: number;
};

const normalizeKey = (value: string): string => (
    value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .trim()
);

export function parseOcrSpeakerNames(text: string): string[] {
    const names = new Set<string>();
    const lineMatches = text.match(/(^|\n)\s*([A-Za-z][A-Za-z0-9 _-]{1,30})\s*:/g) ?? [];

    for (const match of lineMatches) {
        const name = match.replace(/(^|\n)\s*/, '').replace(/:$/, '');
        const normalized = normalizeKey(name);
        if (normalized) names.add(normalized);
    }

    const uppercaseMatches = text.match(/\b[A-Z]{2,}\b/g) ?? [];
    for (const match of uppercaseMatches) {
        const normalized = normalizeKey(match);
        if (normalized) names.add(normalized);
    }

    return Array.from(names);
}

export function scoreOcrMatch(text: string, candidate: NameCandidate): number {
    const normalizedText = text.toLowerCase();
    const candidateNames = [candidate.name, ...(candidate.aliases ?? [])]
        .map(name => normalizeKey(name))
        .filter(Boolean);
    const parsedNames = parseOcrSpeakerNames(text);

    if (candidateNames.some(name => parsedNames.includes(name))) {
        return 1;
    }

    if (candidateNames.some(name => normalizedText.includes(name))) {
        return 0.7;
    }

    return 0;
}

const toNormalizedBox = (box: unknown): NormalizedBox | null => {
    if (!box || typeof box !== 'object') return null;
    const data = box as { x?: number; y?: number; width?: number; height?: number; unit?: string };
    if (typeof data.x !== 'number' || typeof data.y !== 'number' ||
        typeof data.width !== 'number' || typeof data.height !== 'number') {
        return null;
    }
    if (data.unit && data.unit !== 'ratio') return null;
    return { x: data.x, y: data.y, width: data.width, height: data.height };
};

const boxCenter = (box: NormalizedBox): { x: number; y: number } => ({
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
});

const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => (
    Math.hypot(a.x - b.x, a.y - b.y)
);

const toInputJsonValue = (value: unknown): Prisma.InputJsonValue => (
    value as Prisma.InputJsonValue
);

export async function ensurePageOcr(pageId: string, imageBase64: string): Promise<SpeechBubble[]> {
    const page = await prisma.page.findUnique({
        where: { id: pageId },
        select: { analysisData: true },
    });

    const analysisData = (page?.analysisData && typeof page.analysisData === 'object' && !Array.isArray(page.analysisData))
        ? page.analysisData as Record<string, unknown>
        : {};

    const cached = (analysisData.ocr as { bubbles?: SpeechBubble[] } | undefined)?.bubbles;
    if (Array.isArray(cached)) {
        return cached;
    }

    const bubbles = await extractSpeechBubbles(imageBase64);
    const nextData = {
        ...analysisData,
        ocr: {
            bubbles,
            updatedAt: new Date().toISOString(),
        },
    };

    await prisma.page.update({
        where: { id: pageId },
        data: { analysisData: toInputJsonValue(nextData) },
    });

    return bubbles;
}

export async function associateBubblesToAppearances(
    pageId: string,
    bubbles: SpeechBubble[],
    maxDistance: number = DEFAULT_MAX_DISTANCE
): Promise<number> {
    if (bubbles.length === 0) return 0;

    const appearances = await prisma.characterAppearance.findMany({
        where: { panel: { pageId } },
        select: {
            id: true,
            bbox: true,
            evidence: {
                select: {
                    cues: true,
                    context: true,
                    ocrText: true,
                },
            },
        },
    });

    if (appearances.length === 0) return 0;

    let updated = 0;
    const operations = [];

    for (const appearance of appearances) {
        const appearanceBox = toNormalizedBox(appearance.bbox);
        if (!appearanceBox) continue;
        const appearanceCenter = boxCenter(appearanceBox);

        let bestBubble: SpeechBubble | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;

        for (const bubble of bubbles) {
            const bubbleBox = toNormalizedBox(bubble.bbox);
            if (!bubbleBox) continue;
            const bubbleCenter = boxCenter(bubbleBox);
            const dist = distance(appearanceCenter, bubbleCenter);
            if (dist < bestDistance) {
                bestDistance = dist;
                bestBubble = bubble;
            }
        }

        if (!bestBubble || bestDistance > maxDistance) continue;

        const parsedNames = parseOcrSpeakerNames(bestBubble.text);
        const existingCues = (appearance.evidence?.cues && typeof appearance.evidence.cues === 'object')
            ? appearance.evidence.cues
            : {};
        const existingContext = (appearance.evidence?.context && typeof appearance.evidence.context === 'object')
            ? appearance.evidence.context
            : {};

        const nextCues = {
            ...existingCues,
            ocr: {
                names: parsedNames,
            },
        };
        const nextContext = {
            ...existingContext,
            bubble: bestBubble,
        };

        operations.push(
            prisma.appearanceEvidence.upsert({
                where: { appearanceId: appearance.id },
                create: {
                    appearanceId: appearance.id,
                    ocrText: bestBubble.text,
                    cues: nextCues,
                    context: nextContext,
                },
                update: {
                    ocrText: bestBubble.text,
                    cues: nextCues,
                    context: nextContext,
                },
            })
        );
        updated += 1;
    }

    if (operations.length === 0) return 0;

    await prisma.$transaction(operations);

    logger.debug(`Associated OCR text with ${updated} appearances on page ${pageId}`);

    return updated;
}
