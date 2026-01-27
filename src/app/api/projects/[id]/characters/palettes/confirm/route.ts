import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';
import { confirmPalette } from '@/lib/characters/palette-inference';
import { prisma } from '@/lib/db/prisma';

const logger = createLogger('palette-confirm-api');

const ConfirmPaletteSchema = z.object({
    seriesCharacterId: z.string().cuid().optional().nullable(),
    variantId: z.string().cuid().optional().nullable(),
    hairColor: z.string().min(1),
    eyeColor: z.string().min(1),
    skinTone: z.string().min(1),
    outfits: z.unknown().optional(),
    confidence: z.number().min(0).max(1).optional().nullable(),
    referenceAssetId: z.string().cuid().optional().nullable(),
});

/**
 * POST /api/projects/[id]/characters/palettes/confirm
 * Confirm and persist a palette candidate for a series character/variant.
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await context.params;
        if (projectId === 'temp') {
            return NextResponse.json({ error: 'Palette confirmation requires a saved project' }, { status: 400 });
        }

        const projectResult = await requireProject(projectId, userId, { select: { seriesId: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const seriesId = projectResult.project.seriesId;
        if (!seriesId) {
            return NextResponse.json({ error: 'Project has no series' }, { status: 400 });
        }

        const body = await req.json();
        const parsed = ConfirmPaletteSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid palette data' }, { status: 400 });
        }

        const { seriesCharacterId, variantId } = parsed.data;
        if (!seriesCharacterId && !variantId) {
            return NextResponse.json({ error: 'Palette owner required' }, { status: 400 });
        }

        if (seriesCharacterId) {
            const exists = await prisma.seriesCharacter.findFirst({
                where: { id: seriesCharacterId, seriesId },
                select: { id: true },
            });
            if (!exists) {
                return NextResponse.json({ error: 'Series character not found' }, { status: 404 });
            }
        }

        if (variantId) {
            const variant = await prisma.characterVariant.findFirst({
                where: { id: variantId, seriesCharacter: { seriesId } },
                select: { id: true, seriesCharacterId: true },
            });
            if (!variant) {
                return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
            }
            if (seriesCharacterId && variant.seriesCharacterId !== seriesCharacterId) {
                return NextResponse.json({ error: 'Variant does not belong to character' }, { status: 400 });
            }
        }

        const palette = await confirmPalette({
            seriesCharacterId: seriesCharacterId ?? null,
            variantId: variantId ?? null,
            hairColor: parsed.data.hairColor,
            eyeColor: parsed.data.eyeColor,
            skinTone: parsed.data.skinTone,
            outfits: parsed.data.outfits,
            confidence: parsed.data.confidence ?? null,
            source: 'palette-inference',
            meta: {
                referenceAssetId: parsed.data.referenceAssetId ?? null,
                confirmedBy: userId,
                projectId,
            },
        });

        return NextResponse.json({ palette });
    } catch (error) {
        logger.error('Failed to confirm palette', error);
        return NextResponse.json({ error: 'Failed to confirm palette' }, { status: 500 });
    }
}
