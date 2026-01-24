import 'server-only';
import { prisma } from '@/lib/db/prisma';
import type { JobStatus, PageStatus, ProjectStatus, Prisma } from '@prisma/client';

const ACTIVE_JOB_STATUSES = ['QUEUED', 'RUNNING', 'PAUSED'] as const satisfies readonly JobStatus[];
const IN_PROGRESS_PAGE_STATUSES = ['PROCESSING', 'ANALYZING'] as const;
const FINAL_PAGE_STATUSES = ['COMPLETED', 'FAILED', 'SKIPPED'] as const;

type PageStatusCounts = {
    total: number;
    completed: number;
    failed: number;
    skipped: number;
    processing: number;
    analyzing: number;
};

type ProcessingSnapshot = PageStatusCounts & {
    pending: number;
    hasActiveJob: boolean;
    status: ProjectStatus;
};

const getEmptyCounts = (): PageStatusCounts => ({
    total: 0,
    completed: 0,
    failed: 0,
    skipped: 0,
    processing: 0,
    analyzing: 0,
});

const toPendingCount = (counts: PageStatusCounts): number => {
    const inProgress = counts.processing + counts.analyzing;
    const finalized = counts.completed + counts.failed + counts.skipped;
    return Math.max(0, counts.total - inProgress - finalized);
};

/**
 * Processing status source-of-truth:
 * - Page statuses + active processing jobs determine project processing status.
 * - Project.status is derived and updated only via syncProjectProcessingState().
 */
export const deriveProjectStatus = (
    counts: PageStatusCounts,
    hasActiveJob: boolean
): ProjectStatus => {
    if (hasActiveJob) return 'PROCESSING';
    if (counts.total === 0) return 'DRAFT';
    if (counts.processing > 0 || counts.analyzing > 0) return 'PROCESSING';

    const pending = toPendingCount(counts);
    if (pending > 0) return 'DRAFT';
    if (counts.completed === 0 && counts.failed + counts.skipped > 0) return 'FAILED';
    return 'COMPLETED';
};

const accumulateCounts = (
    rows: Array<{ status: PageStatus; _count: { _all: number } }>
): PageStatusCounts => {
    const counts = getEmptyCounts();

    for (const row of rows) {
        const amount = row._count._all;
        counts.total += amount;

        switch (row.status) {
            case 'COMPLETED':
                counts.completed += amount;
                break;
            case 'FAILED':
                counts.failed += amount;
                break;
            case 'SKIPPED':
                counts.skipped += amount;
                break;
            case 'PROCESSING':
                counts.processing += amount;
                break;
            case 'ANALYZING':
                counts.analyzing += amount;
                break;
            default:
                break;
        }
    }

    return counts;
};

export const getProjectProcessingSnapshot = async (
    projectId: string,
    prismaClient: Prisma.TransactionClient | typeof prisma = prisma
): Promise<ProcessingSnapshot> => {
    const [pageGroups, activeJob] = await Promise.all([
        prismaClient.page.groupBy({
            by: ['status'],
            where: { projectId },
            _count: { _all: true },
        }),
        prismaClient.processingJob.findFirst({
            where: {
                projectId,
                status: { in: [...ACTIVE_JOB_STATUSES] },
            },
            select: { id: true },
            orderBy: { createdAt: 'desc' },
        }),
    ]);

    const counts = accumulateCounts(pageGroups);
    const hasActiveJob = Boolean(activeJob);
    const status = deriveProjectStatus(counts, hasActiveJob);

    return {
        ...counts,
        pending: toPendingCount(counts),
        hasActiveJob,
        status,
    };
};

export const syncProjectProcessingState = async (
    projectId: string,
    prismaClient: Prisma.TransactionClient | typeof prisma = prisma
): Promise<ProcessingSnapshot> => {
    const snapshot = await getProjectProcessingSnapshot(projectId, prismaClient);

    await prismaClient.project.update({
        where: { id: projectId },
        data: {
            status: snapshot.status,
            totalPages: snapshot.total,
            processedPages: snapshot.completed,
        },
    });

    return snapshot;
};

export const PROCESSING_STATUS_META = {
    ACTIVE_JOB_STATUSES,
    IN_PROGRESS_PAGE_STATUSES,
    FINAL_PAGE_STATUSES,
};
