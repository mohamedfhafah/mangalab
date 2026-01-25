import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('credit-history');

export async function GET() {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userId = session.user.id;

        // Get user info
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                credits: true,
                plan: true,
                isUnlimited: true,
            },
        });

        // Get all projects with their pages and processing info
        const projects = await prisma.project.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
            select: {
                id: true,
                name: true,
                status: true,
                colorStyle: true,
                targetLang: true,
                resolution: true,
                aiModel: true,
                doColorize: true,
                doTranslate: true,
                totalPages: true,
                processedPages: true,
                createdAt: true,
                updatedAt: true,
                pages: {
                    select: {
                        id: true,
                        pageNumber: true,
                        status: true,
                        processedAt: true,
                    },
                    orderBy: { pageNumber: 'asc' },
                },
            },
        });

        // Get usage logs grouped by project (via endpoint pattern)
        const usageLogs = await prisma.usageLog.findMany({
            where: {
                userId,
                success: true,
                credits: { gt: 0 },
            },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                action: true,
                endpoint: true,
                credits: true,
                projectId: true,
                createdAt: true,
            },
        });

        const processedPayments = await prisma.processedPayment.findMany({
            where: { userId },
            orderBy: { processedAt: 'desc' },
            select: {
                id: true,
                creditsAdded: true,
                type: true,
                processedAt: true,
            },
        });

        // Calculate credits per project (resolution + model based: HD Flash=1, HD Pro=2, HD+=3, 4K=5)
        const usageByProject = usageLogs.reduce<Record<string, number>>((acc, log) => {
            if (!log.projectId) return acc;
            acc[log.projectId] = (acc[log.projectId] || 0) + log.credits;
            return acc;
        }, {});

        const projectCredits = projects.map(project => {
            // Calculate credits per page based on resolution and AI model
            let creditsPerPage = 1;
            if (project.resolution === 'FOUR_K') {
                creditsPerPage = 5;
            } else if (project.resolution === 'HD_PLUS') {
                creditsPerPage = 3;
            } else if (project.resolution === 'HD' && project.aiModel === 'PRO') {
                creditsPerPage = 2; // HD Pro
            } else {
                creditsPerPage = 1; // HD Flash
            }

            const creditsUsed = usageByProject[project.id] || 0;

            // Get processing details
            const operations: string[] = [];
            if (project.doColorize) operations.push('COLORIZE');
            if (project.doTranslate) operations.push('TRANSLATE');

            return {
                id: project.id,
                name: project.name,
                status: project.status,
                operations,
                resolution: project.resolution,
                creditsPerPage, // Include this for display
                colorStyle: project.colorStyle,
                targetLang: project.targetLang,
                totalPages: project.totalPages,
                processedPages: project.processedPages,
                creditsUsed,
                createdAt: project.createdAt,
                updatedAt: project.updatedAt,
                pages: project.pages.map(page => ({
                    id: page.id,
                    pageNumber: page.pageNumber,
                    status: page.status,
                    creditsUsed: page.status === 'COMPLETED' ? creditsPerPage : 0,
                    processedAt: page.processedAt,
                })),
            };
        });

        // Calculate totals
        const totalCreditsUsed = usageLogs.reduce((sum, log) => sum + log.credits, 0);
        const totalPagesProcessed = projectCredits.reduce((sum, p) => sum + p.processedPages, 0);

        // Get monthly breakdown
        const now = new Date();
        const monthlyBreakdown = [];
        for (let i = 0; i < 6; i++) {
            const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);

            const monthCredits = usageLogs.filter(log => {
                const logDate = new Date(log.createdAt);
                return logDate >= monthStart && logDate <= monthEnd;
            }).reduce((sum, log) => sum + log.credits, 0);

            monthlyBreakdown.push({
                month: monthStart.toISOString(),
                credits: monthCredits,
            });
        }

        const projectNameById = new Map(projects.map(project => [project.id, project.name]));
        const usageLedger = usageLogs.map(log => ({
            id: log.id,
            kind: 'USAGE',
            credits: log.credits,
            createdAt: log.createdAt,
            projectId: log.projectId,
            projectName: log.projectId ? projectNameById.get(log.projectId) ?? null : null,
            source: log.action,
        }));
        const additionLedger = processedPayments.map(payment => ({
            id: payment.id,
            kind: 'ADDITION',
            credits: payment.creditsAdded,
            createdAt: payment.processedAt,
            source: payment.type,
        }));
        const ledger = [...usageLedger, ...additionLedger].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        return NextResponse.json({
            user: {
                credits: user?.credits ?? 0,
                plan: user?.plan ?? 'FREE',
                isUnlimited: user?.isUnlimited ?? false,
            },
            summary: {
                totalCreditsUsed,
                totalPagesProcessed,
                totalProjects: projects.length,
            },
            monthlyBreakdown,
            ledger,
            projects: projectCredits,
        });
    } catch (error) {
        logger.error('Error fetching credit history', error);
        return NextResponse.json(
            { error: 'Failed to fetch credit history' },
            { status: 500 }
        );
    }
}
