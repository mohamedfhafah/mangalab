import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';
import {
    DEFAULT_COLOR,
    DEFAULT_SKIN_TONE,
    normalizeColorInput,
    normalizeOutfits,
} from '@/lib/characters/character-profile';

const logger = createLogger('series-palette-detail');

const PaletteUpdateSchema = z.object({
    label: z.string().trim().max(100).optional().nullable(),
    hairColor: z.string().optional().nullable(),
    eyeColor: z.string().optional().nullable(),
    skinTone: z.string().optional().nullable(),
    outfits: z.unknown().optional(),
    confidence: z.number().min(0).max(1).optional().nullable(),
    source: z.string().trim().max(100).optional().nullable(),
    meta: z.unknown().optional(),
});

/**
 * PATCH /api/series/[id]/palettes/[paletteId]
 * Update a palette.
 */
export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string; paletteId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, paletteId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const palette = await prisma.characterPalette.findFirst({
            where: {
                id: paletteId,
                OR: [
                    { seriesCharacter: { seriesId } },
                    { variant: { seriesCharacter: { seriesId } } },
                ],
            },
        });
        if (!palette) {
            return NextResponse.json({ error: 'Palette not found' }, { status: 404 });
        }

        const body = await req.json();
        const parsed = PaletteUpdateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid palette data' }, { status: 400 });
        }

        const update = parsed.data;
        const next = await prisma.characterPalette.update({
            where: { id: paletteId },
            data: {
                ...(update.label !== undefined ? { label: update.label ?? null } : {}),
                ...(update.hairColor !== undefined
                    ? { hairColor: normalizeColorInput(update.hairColor, DEFAULT_COLOR) }
                    : {}),
                ...(update.eyeColor !== undefined
                    ? { eyeColor: normalizeColorInput(update.eyeColor, DEFAULT_COLOR) }
                    : {}),
                ...(update.skinTone !== undefined
                    ? { skinTone: normalizeColorInput(update.skinTone, DEFAULT_SKIN_TONE) }
                    : {}),
                ...(update.outfits !== undefined ? { outfits: normalizeOutfits(update.outfits) } : {}),
                ...(update.confidence !== undefined
                    ? { confidence: typeof update.confidence === 'number' ? update.confidence : null }
                    : {}),
                ...(update.source !== undefined ? { source: update.source ?? null } : {}),
                ...(update.meta !== undefined ? { meta: update.meta ?? null } : {}),
            },
        });

        return NextResponse.json({ palette: next });
    } catch (error) {
        logger.error('Failed to update palette', error);
        return NextResponse.json({ error: 'Failed to update palette' }, { status: 500 });
    }
}

/**
 * DELETE /api/series/[id]/palettes/[paletteId]
 * Delete a palette.
 */
export async function DELETE(
    _req: NextRequest,
    context: { params: Promise<{ id: string; paletteId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, paletteId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const palette = await prisma.characterPalette.findFirst({
            where: {
                id: paletteId,
                OR: [
                    { seriesCharacter: { seriesId } },
                    { variant: { seriesCharacter: { seriesId } } },
                ],
            },
            select: { id: true },
        });
        if (!palette) {
            return NextResponse.json({ error: 'Palette not found' }, { status: 404 });
        }

        await prisma.characterPalette.delete({ where: { id: paletteId } });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Failed to delete palette', error);
        return NextResponse.json({ error: 'Failed to delete palette' }, { status: 500 });
    }
}
