import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('series-reference-detail');

const ReferenceUpdateSchema = z.object({
    label: z.string().trim().max(100).optional().nullable(),
    seriesCharacterId: z.string().cuid().optional().nullable(),
    variantId: z.string().cuid().optional().nullable(),
    confidence: z.number().min(0).max(1).optional().nullable(),
});

/**
 * PATCH /api/series/[id]/references/[referenceId]
 * Update a reference asset.
 */
export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string; referenceId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, referenceId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const reference = await prisma.referenceAsset.findFirst({
            where: { id: referenceId, seriesId },
        });
        if (!reference) {
            return NextResponse.json({ error: 'Reference not found' }, { status: 404 });
        }

        const body = await req.json();
        const parsed = ReferenceUpdateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid reference data' }, { status: 400 });
        }

        const update = parsed.data;

        if (update.seriesCharacterId) {
            const character = await prisma.seriesCharacter.findFirst({
                where: { id: update.seriesCharacterId, seriesId },
                select: { id: true },
            });
            if (!character) {
                return NextResponse.json({ error: 'Character not found' }, { status: 404 });
            }
        }

        if (update.variantId) {
            const variant = await prisma.characterVariant.findFirst({
                where: { id: update.variantId, seriesCharacter: { seriesId } },
                select: { id: true, seriesCharacterId: true },
            });
            if (!variant) {
                return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
            }
            if (update.seriesCharacterId && variant.seriesCharacterId !== update.seriesCharacterId) {
                return NextResponse.json({ error: 'Variant does not belong to character' }, { status: 400 });
            }
        }

        const next = await prisma.referenceAsset.update({
            where: { id: referenceId },
            data: {
                ...(update.label !== undefined ? { label: update.label ?? null } : {}),
                ...(update.seriesCharacterId !== undefined ? { seriesCharacterId: update.seriesCharacterId ?? null } : {}),
                ...(update.variantId !== undefined ? { variantId: update.variantId ?? null } : {}),
                ...(update.confidence !== undefined ? { confidence: update.confidence ?? null } : {}),
            },
        });

        return NextResponse.json({ reference: next });
    } catch (error) {
        logger.error('Failed to update reference', error);
        return NextResponse.json({ error: 'Failed to update reference' }, { status: 500 });
    }
}

/**
 * DELETE /api/series/[id]/references/[referenceId]
 * Delete a reference asset.
 */
export async function DELETE(
    _req: NextRequest,
    context: { params: Promise<{ id: string; referenceId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, referenceId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const reference = await prisma.referenceAsset.findFirst({
            where: { id: referenceId, seriesId },
            select: { id: true },
        });
        if (!reference) {
            return NextResponse.json({ error: 'Reference not found' }, { status: 404 });
        }

        await prisma.referenceAsset.delete({ where: { id: referenceId } });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Failed to delete reference', error);
        return NextResponse.json({ error: 'Failed to delete reference' }, { status: 500 });
    }
}
