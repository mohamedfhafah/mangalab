import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';
import { listUnknownClustersForSeries } from '@/lib/characters/unknown-clusters';

const logger = createLogger('unknown-clusters-api');

/**
 * GET /api/projects/[id]/characters/unknown-clusters
 * List unknown clusters for a project's series.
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

        const { id: projectId } = await context.params;
        const projectResult = await requireProject(projectId, userId, { select: { seriesId: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const seriesId = projectResult.project.seriesId;
        if (!seriesId) {
            return NextResponse.json({ clusters: [] });
        }

        const clusters = await listUnknownClustersForSeries(seriesId);
        return NextResponse.json({ clusters });
    } catch (error) {
        logger.error('[UNKNOWN_CLUSTERS_GET_ERROR]', error);
        return NextResponse.json({ error: 'Failed to fetch unknown clusters' }, { status: 500 });
    }
}
