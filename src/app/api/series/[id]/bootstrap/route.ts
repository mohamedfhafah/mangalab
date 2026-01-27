import { NextRequest, NextResponse, after } from 'next/server';
import { JobStatus } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';
import { createLogger } from '@/lib/utils/logger';
import { isSeriesBootstrapEnabled, queueSeriesBootstrapJob, runSeriesBootstrapJob } from '@/lib/characters/series-bootstrap';

const logger = createLogger('series-bootstrap-status');

type MetadataObject = Record<string, unknown>;

const asObject = (value: unknown): MetadataObject | null => (
    value && typeof value === 'object' ? value as MetadataObject : null
);

const toNumber = (value: unknown): number => (
    typeof value === 'number' && Number.isFinite(value) ? value : 0
);

const toStringArray = (value: unknown): string[] => (
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
);

const deriveStatus = (job: { status: JobStatus; metadata: unknown } | null): string => {
    if (!job) return 'idle';
    const metadata = asObject(job.metadata);
    const phase1 = asObject(metadata?.phase1);
    const skipped = Boolean(phase1?.skipped);
    if (skipped && job.status === JobStatus.COMPLETED) return 'skipped';
    return job.status.toLowerCase();
};

/**
 * GET /api/series/[id]/bootstrap
 * Get latest bootstrap job status and summary.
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

        const job = await prisma.seriesBootstrapJob.findFirst({
            where: { seriesId },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                status: true,
                createdAt: true,
                startedAt: true,
                completedAt: true,
                lastError: true,
                metadata: true,
            },
        });

        const metadata = asObject(job?.metadata);
        const phase1 = asObject(metadata?.phase1);
        const phase2 = asObject(metadata?.phase2);
        const phase3 = asObject(metadata?.phase3);
        const phase4 = asObject(metadata?.phase4);

        const summary = {
            query: typeof phase1?.query === 'string' ? phase1.query : null,
            sources: toStringArray(phase1?.sources),
            characters: toNumber(phase1?.persistedCount) || toNumber(phase1?.normalizedCount),
            references: toNumber(phase2?.referenceAssetsCreated),
            palettes: toNumber(phase2?.imagePaletteCreated) + toNumber(phase2?.textPaletteCreated),
            embeddings: toNumber(phase3?.primaryEmbeddingsCreated) + toNumber(phase3?.fallbackEmbeddingsCreated),
            profiles: toNumber(phase4?.created),
        };

        const status = deriveStatus(job ?? null);
        const canRetry = isSeriesBootstrapEnabled()
            && (!job || ![JobStatus.QUEUED, JobStatus.RUNNING].includes(job.status));

        return NextResponse.json({
            enabled: isSeriesBootstrapEnabled(),
            status,
            job: job ? {
                id: job.id,
                status: job.status,
                createdAt: job.createdAt,
                startedAt: job.startedAt,
                completedAt: job.completedAt,
                lastError: job.lastError,
            } : null,
            summary,
            canRetry,
        });
    } catch (error) {
        logger.error('Failed to load bootstrap status', error);
        return NextResponse.json({ error: 'Failed to load bootstrap status' }, { status: 500 });
    }
}

/**
 * POST /api/series/[id]/bootstrap
 * Queue a manual bootstrap retry.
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

        if (!isSeriesBootstrapEnabled()) {
            return NextResponse.json({ error: 'Series bootstrap disabled' }, { status: 400 });
        }

        const inProgress = await prisma.seriesBootstrapJob.findFirst({
            where: {
                seriesId,
                status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
            },
            select: { id: true },
        });
        if (inProgress) {
            return NextResponse.json({ error: 'Bootstrap already in progress' }, { status: 409 });
        }

        const job = await queueSeriesBootstrapJob({ seriesId, force: true });
        if (!job) {
            return NextResponse.json({ error: 'Unable to queue bootstrap' }, { status: 409 });
        }

        after(() => runSeriesBootstrapJob(job.id));

        return NextResponse.json({ queued: true, jobId: job.id });
    } catch (error) {
        logger.error('Failed to queue bootstrap', error);
        return NextResponse.json({ error: 'Failed to queue bootstrap' }, { status: 500 });
    }
}
