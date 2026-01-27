import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';
import { saveCharacterPalette } from '@/lib/characters/series-characters';

const logger = createLogger('series-palettes-api');

const PaletteSchema = z.object({
    label: z.string().trim().max(100).optional().nullable(),
    hairColor: z.string().optional().nullable(),
    eyeColor: z.string().optional().nullable(),
    skinTone: z.string().optional().nullable(),
    outfits: z.unknown().optional(),
    confidence: z.number().min(0).max(1).optional().nullable(),
    source: z.string().trim().max(100).optional().nullable(),
    meta: z.unknown().optional(),
});

const PaletteCreateSchema = z.object({
    seriesCharacterId: z.string().cuid().optional().nullable(),
    variantId: z.string().cuid().optional().nullable(),
    palette: PaletteSchema,
});

/**
 * POST /api/series/[id]/palettes
 * Create a palette for a series character or variant.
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

        const { id: seriesId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const body = await req.json();
        const parsed = PaletteCreateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid palette data' }, { status: 400 });
        }

        const { seriesCharacterId, variantId, palette } = parsed.data;

        if (seriesCharacterId) {
            const character = await prisma.seriesCharacter.findFirst({
                where: { id: seriesCharacterId, seriesId },
                select: { id: true },
            });
            if (!character) {
                return NextResponse.json({ error: 'Character not found' }, { status: 404 });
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

        const created = await saveCharacterPalette({
            seriesCharacterId: seriesCharacterId ?? null,
            variantId: variantId ?? null,
            palette,
        });

        return NextResponse.json({ palette: created });
    } catch (error) {
        logger.error('Failed to create palette', error);
        return NextResponse.json({ error: 'Failed to create palette' }, { status: 500 });
    }
}
