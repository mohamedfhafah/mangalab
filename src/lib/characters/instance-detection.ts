import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { CharacterAppearanceInputSchema, PanelGeometrySchema, type CharacterAppearanceInput, type PanelGeometry } from '@/lib/characters/appearance-schema';

const logger = createLogger('instance-detection');

export type PanelSnapshot = {
    id: string;
    geometry: unknown;
    cropUrl?: string | null;
};

export function buildDefaultAppearance(panel: PanelSnapshot): CharacterAppearanceInput | null {
    const parsedGeometry = PanelGeometrySchema.safeParse(panel.geometry);
    if (!parsedGeometry.success) {
        return null;
    }

    const appearance: CharacterAppearanceInput = {
        bbox: {
            x: parsedGeometry.data.x,
            y: parsedGeometry.data.y,
            width: parsedGeometry.data.width,
            height: parsedGeometry.data.height,
            unit: parsedGeometry.data.unit,
        },
        cropUrl: panel.cropUrl ?? null,
        confidence: 0,
        status: 'UNKNOWN',
    };

    CharacterAppearanceInputSchema.parse(appearance);
    return appearance;
}

export async function ensureAppearancesForPage(pageId: string): Promise<number> {
    const panels = await prisma.panel.findMany({
        where: { pageId },
        include: { appearances: { select: { id: true } } },
    });

    if (panels.length === 0) return 0;

    const toCreate = panels
        .filter(panel => panel.appearances.length === 0)
        .map(panel => ({
            panelId: panel.id,
            appearance: buildDefaultAppearance({
                id: panel.id,
                geometry: panel.geometry,
                cropUrl: panel.cropUrl,
            }),
        }))
        .filter((entry): entry is { panelId: string; appearance: CharacterAppearanceInput } => Boolean(entry.appearance));

    if (toCreate.length === 0) return 0;

    await prisma.characterAppearance.createMany({
        data: toCreate.map((entry) => ({
            panelId: entry.panelId,
            appearanceIndex: 0,
            bbox: entry.appearance.bbox,
            mask: entry.appearance.mask ?? null,
            cropUrl: entry.appearance.cropUrl ?? null,
            confidence: entry.appearance.confidence ?? null,
            status: entry.appearance.status ?? 'UNKNOWN',
        })),
    });

    logger.debug(`Created ${toCreate.length} default appearances for page ${pageId}`);

    return toCreate.length;
}
