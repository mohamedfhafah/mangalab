import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';
import { autoMergeUnknownClusters, mergeUnknownClusters } from '@/lib/characters/unknown-clusters';

const logger = createLogger('unknown-cluster-merge');

const MergeSchema = z.object({
    primaryId: z.string().optional(),
    secondaryId: z.string().optional(),
    threshold: z.number().min(0).max(1).optional(),
}).refine((data) => {
    if (data.primaryId && data.secondaryId) return true;
    if (typeof data.threshold === 'number') return true;
    return false;
}, { message: 'Provide primaryId + secondaryId or a threshold' });

/**
 * POST /api/projects/[id]/characters/unknown-clusters/merge
 * Merge unknown clusters by ID or auto-merge by similarity threshold.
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
        const parsed = MergeSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid payload' }, { status: 400 });
        }

        if (parsed.data.primaryId && parsed.data.secondaryId) {
            await mergeUnknownClusters(parsed.data.primaryId, parsed.data.secondaryId);
            return NextResponse.json({ merged: 1 });
        }

        const mergedCount = await autoMergeUnknownClusters(seriesId, parsed.data.threshold);
        return NextResponse.json({ merged: mergedCount });
    } catch (error) {
        logger.error('[UNKNOWN_CLUSTER_MERGE_ERROR]', error);
        const message = error instanceof Error ? error.message : 'Failed to merge clusters';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
