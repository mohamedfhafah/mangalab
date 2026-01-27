import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('consistency-smoothing');

type SmoothingConfig = {
    neighborWindow: number;
    supportThreshold: number;
    duplicatePenalty: number;
};

const DEFAULT_CONFIG: SmoothingConfig = {
    neighborWindow: 1,
    supportThreshold: 0.7,
    duplicatePenalty: 0.2,
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export async function applyConsistencySmoothingForPage(
    pageId: string,
    config: Partial<SmoothingConfig> = {}
): Promise<number> {
    const settings: SmoothingConfig = { ...DEFAULT_CONFIG, ...config };

    const page = await prisma.page.findUnique({
        where: { id: pageId },
        select: { id: true, projectId: true, pageNumber: true },
    });

    if (!page) return 0;

    const neighborNumbers = [];
    for (let offset = 1; offset <= settings.neighborWindow; offset += 1) {
        neighborNumbers.push(page.pageNumber - offset, page.pageNumber + offset);
    }

    const neighborPages = await prisma.page.findMany({
        where: {
            projectId: page.projectId,
            pageNumber: { in: neighborNumbers },
        },
        select: { id: true },
    });

    const neighborIds = neighborPages.map(entry => entry.id);
    const supportMap = new Map<string, number>();

    if (neighborIds.length > 0) {
        const neighborAppearances = await prisma.characterAppearance.findMany({
            where: {
                panel: { pageId: { in: neighborIds } },
                status: 'MATCHED',
                seriesCharacterId: { not: null },
            },
            select: {
                seriesCharacterId: true,
                confidence: true,
            },
        });

        for (const appearance of neighborAppearances) {
            if (!appearance.seriesCharacterId) continue;
            const confidence = appearance.confidence ?? 0;
            const current = supportMap.get(appearance.seriesCharacterId) ?? 0;
            if (confidence > current) {
                supportMap.set(appearance.seriesCharacterId, confidence);
            }
        }
    }

    const currentAppearances = await prisma.characterAppearance.findMany({
        where: {
            panel: { pageId },
            seriesCharacterId: { not: null },
        },
        select: {
            id: true,
            panelId: true,
            seriesCharacterId: true,
            status: true,
            confidence: true,
        },
    });

    if (currentAppearances.length === 0) return 0;

    const updates = [];

    for (const appearance of currentAppearances) {
        if (!appearance.seriesCharacterId) continue;
        if (appearance.status !== 'REVIEW') continue;
        const support = supportMap.get(appearance.seriesCharacterId);
        if (support === undefined || support < settings.supportThreshold) continue;

        const boosted = clamp(Math.max(appearance.confidence ?? 0, support), 0, 1);
        updates.push(
            prisma.characterAppearance.update({
                where: { id: appearance.id },
                data: {
                    status: 'MATCHED',
                    confidence: boosted,
                },
            })
        );
    }

    const duplicateMap = new Map<string, typeof currentAppearances>();
    for (const appearance of currentAppearances) {
        if (!appearance.seriesCharacterId) continue;
        const key = `${appearance.panelId}:${appearance.seriesCharacterId}`;
        const bucket = duplicateMap.get(key) ?? [];
        bucket.push(appearance);
        duplicateMap.set(key, bucket);
    }

    for (const bucket of duplicateMap.values()) {
        if (bucket.length <= 1) continue;
        const sorted = [...bucket].sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
        const keep = sorted[0];
        for (const appearance of sorted.slice(1)) {
            const reducedConfidence = clamp((appearance.confidence ?? 0) - settings.duplicatePenalty, 0, 1);
            updates.push(
                prisma.characterAppearance.update({
                    where: { id: appearance.id },
                    data: {
                        status: 'REVIEW',
                        seriesCharacterId: null,
                        confidence: reducedConfidence,
                    },
                })
            );
        }

        if (keep.status !== 'MATCHED') {
            updates.push(
                prisma.characterAppearance.update({
                    where: { id: keep.id },
                    data: { status: 'MATCHED' },
                })
            );
        }
    }

    if (updates.length === 0) return 0;

    await prisma.$transaction(updates);

    logger.debug(`Applied consistency smoothing on ${updates.length} appearances for page ${pageId}`);

    return updates.length;
}
