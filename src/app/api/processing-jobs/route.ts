import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';

export async function GET() {
    const authResult = await requireSession();
    if ('response' in authResult) {
        return authResult.response;
    }

    const { userId } = authResult;

    try {
        // Find active processing jobs for this user
        const jobs = await prisma.processingJob.findMany({
            where: {
                project: { userId },
                status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] },
            },
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
                project: {
                    select: {
                        id: true,
                        name: true,
                        totalPages: true,
                        processedPages: true,
                        pages: {
                            select: { status: true },
                        },
                    },
                },
            },
        });

        const formatted = jobs.map((job) => {
            const completedPages = job.project.pages.filter(p => p.status === 'COMPLETED').length;
            const totalPages = job.project.totalPages || job.project.pages.length;
            const progress = totalPages > 0 ? Math.round((completedPages / totalPages) * 100) : 0;

            // Estimate remaining time (rough: 10s per page)
            const remainingPages = totalPages - completedPages;
            const etaMinutes = Math.max(1, Math.ceil((remainingPages * 10) / 60));

            return {
                id: job.id,
                projectId: job.project.id,
                projectName: job.project.name,
                status: job.status,
                completedPages,
                totalPages,
                progress,
                etaMinutes,
                createdAt: job.createdAt.toISOString(),
            };
        });

        return NextResponse.json({ jobs: formatted });
    } catch (error) {
        console.error('Failed to fetch processing jobs:', error);
        return NextResponse.json({ error: 'Failed to fetch jobs' }, { status: 500 });
    }
}
