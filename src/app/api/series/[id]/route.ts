import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('series-detail');

/**
 * GET /api/series/[id]
 * Fetch a series with characters, variants, palettes, and references.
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
            include: {
                seriesCharacters: {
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
                },
                referenceAssets: {
                    where: {
                        seriesCharacterId: null,
                        variantId: null,
                    },
                    orderBy: { createdAt: 'desc' },
                },
            },
        });

        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        return NextResponse.json({
            series: {
                id: series.id,
                name: series.name,
                updatedAt: series.updatedAt,
                characters: series.seriesCharacters,
                unassignedReferences: series.referenceAssets,
            },
        });
    } catch (error) {
        logger.error('Failed to fetch series detail', error);
        return NextResponse.json({ error: 'Failed to load series' }, { status: 500 });
    }
}
