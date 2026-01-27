import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('series-variant-detail');

const VariantUpdateSchema = z.object({
    name: z.string().trim().min(1).max(100).optional(),
    notes: z.string().trim().max(500).optional().nullable(),
});

/**
 * PATCH /api/series/[id]/characters/[characterId]/variants/[variantId]
 * Update a variant.
 */
export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string; characterId: string; variantId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, characterId, variantId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const variant = await prisma.characterVariant.findFirst({
            where: { id: variantId, seriesCharacterId: characterId, seriesCharacter: { seriesId } },
            select: { id: true },
        });
        if (!variant) {
            return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
        }

        const body = await req.json();
        const parsed = VariantUpdateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid variant data' }, { status: 400 });
        }

        const update = parsed.data;
        const next = await prisma.characterVariant.update({
            where: { id: variantId },
            data: {
                ...(update.name ? { name: update.name.trim() } : {}),
                ...(update.notes !== undefined ? { notes: update.notes?.trim() || null } : {}),
            },
        });

        return NextResponse.json({ variant: next });
    } catch (error) {
        logger.error('Failed to update variant', error);
        return NextResponse.json({ error: 'Failed to update variant' }, { status: 500 });
    }
}

/**
 * DELETE /api/series/[id]/characters/[characterId]/variants/[variantId]
 * Delete a variant.
 */
export async function DELETE(
    _req: NextRequest,
    context: { params: Promise<{ id: string; characterId: string; variantId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, characterId, variantId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const variant = await prisma.characterVariant.findFirst({
            where: { id: variantId, seriesCharacterId: characterId, seriesCharacter: { seriesId } },
            select: { id: true },
        });
        if (!variant) {
            return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
        }

        await prisma.characterVariant.delete({ where: { id: variantId } });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Failed to delete variant', error);
        return NextResponse.json({ error: 'Failed to delete variant' }, { status: 500 });
    }
}
