import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('series-character-detail');

const SeriesCharacterUpdateSchema = z.object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional().nullable(),
    aliases: z.array(z.string().trim().max(50)).optional().nullable(),
    features: z.string().trim().max(200).optional().nullable(),
});

/**
 * PATCH /api/series/[id]/characters/[characterId]
 * Update a series character.
 */
export async function PATCH(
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
        const parsed = SeriesCharacterUpdateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid character data' }, { status: 400 });
        }

        const update = parsed.data;
        const next = await prisma.seriesCharacter.update({
            where: { id: characterId },
            data: {
                ...(update.name ? { name: update.name.trim() } : {}),
                ...(update.description !== undefined ? { description: update.description?.trim() || null } : {}),
                ...(update.aliases !== undefined
                    ? { aliases: update.aliases?.filter(alias => alias.trim().length) ?? [] }
                    : {}),
                ...(update.features !== undefined ? { features: update.features?.trim() || null } : {}),
            },
        });

        return NextResponse.json({ character: next });
    } catch (error) {
        logger.error('Failed to update series character', error);
        return NextResponse.json({ error: 'Failed to update character' }, { status: 500 });
    }
}

/**
 * DELETE /api/series/[id]/characters/[characterId]
 * Delete a series character.
 */
export async function DELETE(
    _req: NextRequest,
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

        await prisma.seriesCharacter.delete({ where: { id: characterId } });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Failed to delete series character', error);
        return NextResponse.json({ error: 'Failed to delete character' }, { status: 500 });
    }
}
