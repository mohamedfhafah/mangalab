import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('series-variants-api');

const VariantSchema = z.object({
    name: z.string().trim().min(1).max(100),
    notes: z.string().trim().max(500).optional().nullable(),
});

/**
 * POST /api/series/[id]/characters/[characterId]/variants
 * Create a new variant for a series character.
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string; characterId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: seriesId, characterId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const character = await prisma.seriesCharacter.findFirst({
            where: { id: characterId, seriesId },
            select: { id: true },
        });
        if (!character) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        const body = await req.json();
        const parsed = VariantSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid variant data' }, { status: 400 });
        }

        const variant = await prisma.characterVariant.create({
            data: {
                seriesCharacterId: characterId,
                name: parsed.data.name.trim(),
                notes: parsed.data.notes?.trim() || null,
            },
        });

        return NextResponse.json({ variant });
    } catch (error) {
        logger.error('Failed to create variant', error);
        return NextResponse.json({ error: 'Failed to create variant' }, { status: 500 });
    }
}
