import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';
import { inferPaletteCandidatesForSeries } from '@/lib/characters/palette-inference';

const logger = createLogger('series-palette-infer');

/**
 * POST /api/series/[id]/palettes/infer
 * Infer palette candidates for a series.
 */
export async function POST(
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

        const candidates = await inferPaletteCandidatesForSeries(seriesId);
        return NextResponse.json({ candidates });
    } catch (error) {
        logger.error('Failed to infer palettes', error);
        return NextResponse.json({ error: 'Failed to infer palettes' }, { status: 500 });
    }
}
