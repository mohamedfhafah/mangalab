import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';
import { promoteUnknownCluster } from '@/lib/characters/unknown-clusters';

const logger = createLogger('unknown-cluster-promote');

const PromoteSchema = z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
    aliases: z.array(z.string().trim().min(1).max(100)).optional(),
    features: z.string().trim().max(500).optional(),
});

/**
 * POST /api/projects/[id]/characters/unknown-clusters/[clusterId]/promote
 * Promote an unknown cluster to a named series character.
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string; clusterId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, clusterId } = await context.params;
        const projectResult = await requireProject(projectId, userId, { select: { seriesId: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const seriesId = projectResult.project.seriesId;
        if (!seriesId) {
            return NextResponse.json({ error: 'Project has no series' }, { status: 400 });
        }

        const body = await req.json();
        const parsed = PromoteSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid payload' }, { status: 400 });
        }

        const result = await promoteUnknownCluster({
            clusterId,
            seriesId,
            name: parsed.data.name,
            description: parsed.data.description ?? null,
            aliases: parsed.data.aliases ?? null,
            features: parsed.data.features ?? null,
        });

        return NextResponse.json(result);
    } catch (error) {
        logger.error('[UNKNOWN_CLUSTER_PROMOTE_ERROR]', error);
        const message = error instanceof Error ? error.message : 'Failed to promote cluster';
        const status = message === 'Cluster not found' ? 404 : 500;
        return NextResponse.json({ error: message }, { status });
    }
}
