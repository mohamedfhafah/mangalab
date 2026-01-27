import sharp from 'sharp';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { PanelGeometrySchema, type PanelGeometry } from '@/lib/characters/appearance-schema';

const logger = createLogger('panel-segmentation');

export type PanelSegment = {
    index: number;
    geometry: PanelGeometry;
};

const stripDataUrl = (value: string): string => {
    const marker = 'base64,';
    const index = value.indexOf(marker);
    return index === -1 ? value : value.slice(index + marker.length);
};

async function getImageDimensions(base64: string): Promise<{ width: number; height: number } | null> {
    try {
        const buffer = Buffer.from(stripDataUrl(base64), 'base64');
        const metadata = await sharp(buffer).metadata();
        if (!metadata.width || !metadata.height) return null;
        return { width: metadata.width, height: metadata.height };
    } catch (error) {
        logger.warn('Failed to read image dimensions', error);
        return null;
    }
}

export async function segmentPagePanels(base64: string): Promise<PanelSegment[]> {
    const dimensions = await getImageDimensions(base64);
    const geometry: PanelGeometry = dimensions
        ? {
            x: 0,
            y: 0,
            width: dimensions.width,
            height: dimensions.height,
            pageWidth: dimensions.width,
            pageHeight: dimensions.height,
            unit: 'px',
        }
        : {
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            unit: 'ratio',
        };

    PanelGeometrySchema.parse(geometry);

    return [{ index: 0, geometry }];
}

export async function ensurePanelsForPage(
    pageId: string,
    base64: string,
    sourceUrl?: string | null
): Promise<number> {
    const existing = await prisma.panel.count({ where: { pageId } });
    if (existing > 0) return 0;

    const panels = await segmentPagePanels(base64);
    if (panels.length === 0) return 0;

    await prisma.panel.createMany({
        data: panels.map(panel => ({
            pageId,
            panelIndex: panel.index,
            geometry: panel.geometry,
            cropUrl: panels.length === 1 ? (sourceUrl ?? null) : null,
        })),
    });

    return panels.length;
}
