import { prisma } from '@/lib/db/prisma';
import { parseGroundingSnapshot, type GroundingSnapshot } from '@/lib/characters/grounding';

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const getSceneContextFromAnalysis = (analysisData?: unknown): unknown | null => {
    if (!analysisData || typeof analysisData !== 'object' || Array.isArray(analysisData)) return null;
    const detection = (analysisData as { detection?: { sceneContext?: unknown } }).detection;
    if (!detection || typeof detection !== 'object') return null;
    const sceneContext = (detection as { sceneContext?: unknown }).sceneContext;
    return sceneContext ?? null;
};

export async function buildGroundingSnapshotForPage(
    pageId: string,
    analysisData?: unknown
): Promise<GroundingSnapshot | null> {
    const appearances = await prisma.characterAppearance.findMany({
        where: {
            panel: { pageId },
            status: 'MATCHED',
            seriesCharacterId: { not: null },
        },
        select: {
            seriesCharacterId: true,
            confidence: true,
        },
    });

    if (appearances.length === 0) return null;

    const characterIds: string[] = [];
    const seen = new Set<string>();
    const confidences: number[] = [];

    for (const appearance of appearances) {
        if (!appearance.seriesCharacterId) continue;
        if (!seen.has(appearance.seriesCharacterId)) {
            seen.add(appearance.seriesCharacterId);
            characterIds.push(appearance.seriesCharacterId);
        }
        if (typeof appearance.confidence === 'number') {
            confidences.push(appearance.confidence);
        }
    }

    if (characterIds.length === 0) return null;

    const averageConfidence = confidences.length
        ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
        : 1;

    const baseSnapshot = {
        characterIds,
        confidence: clamp(averageConfidence, 0, 1),
    };

    const sceneContext = getSceneContextFromAnalysis(analysisData);
    const candidate = sceneContext ? { ...baseSnapshot, sceneContext } : baseSnapshot;

    return parseGroundingSnapshot(candidate) ?? (sceneContext ? parseGroundingSnapshot(baseSnapshot) : null);
}
