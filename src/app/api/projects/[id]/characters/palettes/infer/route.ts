import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';
import { inferPaletteCandidatesForSeries } from '@/lib/characters/palette-inference';
import { prisma } from '@/lib/db/prisma';

const logger = createLogger('palette-inference-api');

/**
 * POST /api/projects/[id]/characters/palettes/infer
 * Infer palette candidates from reference assets for a project's series.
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

        const { id: projectId } = await context.params;
        if (projectId === 'temp') {
            return NextResponse.json({ error: 'Palette inference requires a saved project' }, { status: 400 });
        }

        const projectResult = await requireProject(projectId, userId, { select: { seriesId: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const seriesId = projectResult.project.seriesId;
        if (!seriesId) {
            return NextResponse.json({ error: 'Project has no series' }, { status: 400 });
        }

        const candidates = await inferPaletteCandidatesForSeries(seriesId);
        if (candidates.length === 0) {
            return NextResponse.json({ candidates: [] });
        }

        const seriesCharacterIds = Array.from(new Set(
            candidates.map(candidate => candidate.seriesCharacterId).filter(Boolean)
        ));
        const variantIds = Array.from(new Set(
            candidates.map(candidate => candidate.variantId).filter(Boolean)
        ));

        const paletteFilters = [];
        if (seriesCharacterIds.length) {
            paletteFilters.push({ seriesCharacterId: { in: seriesCharacterIds } });
        }
        if (variantIds.length) {
            paletteFilters.push({ variantId: { in: variantIds } });
        }

        const existing = paletteFilters.length
            ? await prisma.characterPalette.findMany({
                where: { OR: paletteFilters },
                select: { seriesCharacterId: true, variantId: true },
            })
            : [];

        const existingSeries = new Set(
            existing.map(entry => entry.seriesCharacterId).filter(Boolean)
        );
        const existingVariants = new Set(
            existing.map(entry => entry.variantId).filter(Boolean)
        );

        const filtered = candidates.filter(candidate =>
            candidate.variantId
                ? !existingVariants.has(candidate.variantId)
                : !existingSeries.has(candidate.seriesCharacterId)
        );

        return NextResponse.json({ candidates: filtered });
    } catch (error) {
        logger.error('Failed to infer palettes', error);
        return NextResponse.json({ error: 'Failed to infer palettes' }, { status: 500 });
    }
}
