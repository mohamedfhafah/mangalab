import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('series-characters-api');

const SeriesCharacterSchema = z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional().nullable(),
    aliases: z.array(z.string().trim().max(50)).optional().nullable(),
    features: z.string().trim().max(200).optional().nullable(),
});

/**
 * GET /api/series/[id]/characters
 * List characters for a series.
 */
export async function GET(
    _req: NextRequest,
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

        const characters = await prisma.seriesCharacter.findMany({
            where: { seriesId },
            orderBy: { name: 'asc' },
            include: {
                palettes: { orderBy: { createdAt: 'desc' } },
                references: { orderBy: { createdAt: 'desc' } },
                variants: {
                    orderBy: { createdAt: 'asc' },
                    include: {
                        palettes: { orderBy: { createdAt: 'desc' } },
                        references: { orderBy: { createdAt: 'desc' } },
                    },
                },
            },
        });

        return NextResponse.json({ characters });
    } catch (error) {
        logger.error('Failed to list series characters', error);
        return NextResponse.json({ error: 'Failed to load characters' }, { status: 500 });
    }
}

/**
 * POST /api/series/[id]/characters
 * Create a new series character.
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
        const parsed = SeriesCharacterSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid character data' }, { status: 400 });
        }

        const character = await prisma.seriesCharacter.create({
            data: {
                seriesId,
                name: parsed.data.name.trim(),
                description: parsed.data.description?.trim() || null,
                aliases: parsed.data.aliases?.filter(alias => alias.trim().length) ?? [],
                features: parsed.data.features?.trim() || null,
            },
        });

        return NextResponse.json({ character });
    } catch (error) {
        logger.error('Failed to create series character', error);
        return NextResponse.json({ error: 'Failed to create character' }, { status: 500 });
    }
}
