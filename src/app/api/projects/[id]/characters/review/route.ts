import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireProject, requireSession } from '@/lib/api/guards';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('character-review-api');

const ReviewUpdateSchema = z.object({
    appearanceId: z.string(),
    status: z.enum(['MATCHED', 'UNKNOWN']).optional(),
    seriesCharacterId: z.string().nullable().optional(),
    variantId: z.string().nullable().optional(),
});

const ReviewPatchSchema = z.object({
    updates: z.array(ReviewUpdateSchema).min(1),
});

const STATUS_FILTERS: Record<string, Array<'MATCHED' | 'REVIEW' | 'UNKNOWN'>> = {
    all: ['MATCHED', 'REVIEW', 'UNKNOWN'],
    matched: ['MATCHED'],
    review: ['REVIEW'],
    unknown: ['UNKNOWN'],
};

type ReviewStatus = 'MATCHED' | 'REVIEW' | 'UNKNOWN';

const resolveStatusFilter = (value: string | null): ReviewStatus[] => {
    if (!value) return ['REVIEW', 'UNKNOWN'];
    return STATUS_FILTERS[value] ?? ['REVIEW', 'UNKNOWN'];
};

/**
 * GET /api/projects/[id]/characters/review
 * List panel appearances that need review.
 */
export async function GET(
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
        const projectResult = await requireProject(projectId, userId, { select: { seriesId: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const seriesId = projectResult.project.seriesId;
        if (!seriesId) {
            return NextResponse.json({ seriesId: null, characters: [], panels: [] });
        }

        const statusFilter = resolveStatusFilter(req.nextUrl.searchParams.get('status'));

        const characters = await prisma.seriesCharacter.findMany({
            where: { seriesId },
            orderBy: { name: 'asc' },
            select: {
                id: true,
                name: true,
                variants: {
                    orderBy: { name: 'asc' },
                    select: { id: true, name: true },
                },
            },
        });

        const panels = await prisma.panel.findMany({
            where: {
                page: { projectId },
                appearances: { some: { status: { in: statusFilter } } },
            },
            orderBy: [
                { page: { pageNumber: 'asc' } },
                { panelIndex: 'asc' },
            ],
            select: {
                id: true,
                panelIndex: true,
                geometry: true,
                cropUrl: true,
                page: {
                    select: {
                        id: true,
                        pageNumber: true,
                        originalUrl: true,
                    },
                },
                appearances: {
                    where: { status: { in: statusFilter } },
                    orderBy: { appearanceIndex: 'asc' },
                    select: {
                        id: true,
                        appearanceIndex: true,
                        bbox: true,
                        cropUrl: true,
                        confidence: true,
                        status: true,
                        seriesCharacterId: true,
                        variantId: true,
                        unknownClusterId: true,
                    },
                },
            },
        });

        return NextResponse.json({ seriesId, characters, panels });
    } catch (error) {
        logger.error('[CHARACTER_REVIEW_GET_ERROR]', error);
        return NextResponse.json({ error: 'Failed to load review data' }, { status: 500 });
    }
}

/**
 * PATCH /api/projects/[id]/characters/review
 * Update appearance assignments after manual review.
 */
export async function PATCH(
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
        const projectResult = await requireProject(projectId, userId, { select: { seriesId: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const seriesId = projectResult.project.seriesId;
        if (!seriesId) {
            return NextResponse.json({ error: 'Project has no series' }, { status: 400 });
        }

        const body = await req.json();
        const parsed = ReviewPatchSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid payload' }, { status: 400 });
        }

        const updates = parsed.data.updates;
        const appearanceIds = Array.from(new Set(updates.map(update => update.appearanceId)));

        const appearances = await prisma.characterAppearance.findMany({
            where: {
                id: { in: appearanceIds },
                panel: { page: { projectId } },
            },
            select: { id: true },
        });

        if (appearances.length !== appearanceIds.length) {
            return NextResponse.json({ error: 'One or more appearances not found' }, { status: 404 });
        }

        const characterIds = Array.from(new Set(
            updates
                .map(update => update.seriesCharacterId ?? null)
                .filter((id): id is string => Boolean(id))
        ));

        if (characterIds.length > 0) {
            const characters = await prisma.seriesCharacter.findMany({
                where: { id: { in: characterIds }, seriesId },
                select: { id: true },
            });
            if (characters.length !== characterIds.length) {
                return NextResponse.json({ error: 'Invalid series character assignment' }, { status: 400 });
            }
        }

        const variantIds = Array.from(new Set(
            updates
                .map(update => update.variantId ?? null)
                .filter((id): id is string => Boolean(id))
        ));

        const variantMap = new Map<string, string>();
        if (variantIds.length > 0) {
            const variants = await prisma.characterVariant.findMany({
                where: { id: { in: variantIds } },
                select: { id: true, seriesCharacterId: true },
            });
            if (variants.length !== variantIds.length) {
                return NextResponse.json({ error: 'Invalid variant assignment' }, { status: 400 });
            }
            for (const variant of variants) {
                variantMap.set(variant.id, variant.seriesCharacterId);
            }
        }

        for (const update of updates) {
            if (update.variantId && !update.seriesCharacterId) {
                return NextResponse.json({ error: 'Variant requires a character assignment' }, { status: 400 });
            }
            if (update.variantId) {
                const ownerId = variantMap.get(update.variantId);
                if (!ownerId || ownerId !== update.seriesCharacterId) {
                    return NextResponse.json({ error: 'Variant does not belong to character' }, { status: 400 });
                }
            }
        }

        for (const update of updates) {
            let nextStatus: ReviewStatus;
            let seriesCharacterId = update.seriesCharacterId ?? null;
            let variantId = update.variantId ?? null;

            if (update.status === 'UNKNOWN') {
                nextStatus = 'UNKNOWN';
                seriesCharacterId = null;
                variantId = null;
            } else if (update.status === 'MATCHED') {
                if (!seriesCharacterId) {
                    return NextResponse.json({ error: 'Matched appearances require a character' }, { status: 400 });
                }
                nextStatus = 'MATCHED';
            } else {
                nextStatus = seriesCharacterId ? 'MATCHED' : 'UNKNOWN';
                if (!seriesCharacterId) {
                    variantId = null;
                }
            }

            await prisma.characterAppearance.update({
                where: { id: update.appearanceId },
                data: {
                    status: nextStatus,
                    seriesCharacterId,
                    variantId,
                    ...(nextStatus === 'MATCHED' ? { unknownClusterId: null } : {}),
                },
            });
        }

        return NextResponse.json({ updated: updates.length });
    } catch (error) {
        logger.error('[CHARACTER_REVIEW_PATCH_ERROR]', error);
        const message = error instanceof Error ? error.message : 'Failed to update review assignments';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
