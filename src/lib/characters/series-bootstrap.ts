import { JobStatus } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('series-bootstrap');

export const SERIES_BOOTSTRAP_ENV = 'AUTO_SERIES_BOOTSTRAP';

export function isSeriesBootstrapEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
    const flag = env[SERIES_BOOTSTRAP_ENV];
    if (flag === undefined) return true;
    return flag === 'true';
}

export async function shouldQueueSeriesBootstrap(seriesId: string): Promise<boolean> {
    const [characterCount, inProgress] = await Promise.all([
        prisma.seriesCharacter.count({ where: { seriesId } }),
        prisma.seriesBootstrapJob.findFirst({
            where: {
                seriesId,
                status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
            },
            select: { id: true },
        }),
    ]);

    if (characterCount > 0) return false;
    return !inProgress;
}

export async function queueSeriesBootstrapJob(params: {
    seriesId: string;
    projectId?: string | null;
}): Promise<{ id: string } | null> {
    const shouldQueue = await shouldQueueSeriesBootstrap(params.seriesId);
    if (!shouldQueue) return null;

    const job = await prisma.seriesBootstrapJob.create({
        data: {
            seriesId: params.seriesId,
            projectId: params.projectId ?? null,
            status: JobStatus.QUEUED,
            metadata: {
                phase: 0,
                note: 'Auto-bootstrap scaffold only',
            },
        },
        select: { id: true },
    });

    return job;
}

export async function runSeriesBootstrapJob(jobId: string): Promise<void> {
    const job = await prisma.seriesBootstrapJob.findUnique({
        where: { id: jobId },
        select: { id: true, status: true },
    });

    if (!job || job.status !== JobStatus.QUEUED) {
        return;
    }

    await prisma.seriesBootstrapJob.update({
        where: { id: jobId },
        data: {
            status: JobStatus.RUNNING,
            startedAt: new Date(),
        },
    });

    try {
        await prisma.seriesBootstrapJob.update({
            where: { id: jobId },
            data: {
                status: JobStatus.COMPLETED,
                completedAt: new Date(),
            },
        });
    } catch (error) {
        logger.error('Bootstrap job failed', error);
        await prisma.seriesBootstrapJob.update({
            where: { id: jobId },
            data: {
                status: JobStatus.FAILED,
                lastError: error instanceof Error ? error.message : 'Unknown error',
                completedAt: new Date(),
            },
        });
    }
}
