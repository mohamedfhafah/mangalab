import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('user-stats');

// GET /api/user/stats - Get user usage statistics
export async function GET() {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userId = session.user.id;
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

        // Fetch all stats in parallel
        const [
            user,
            projectCount,
            projectsByStatus,
            totalPages,
            completedPages,
            usageByAction,
            recentActivity,
        ] = await Promise.all([
            // User info
            prisma.user.findUnique({
                where: { id: userId },
                select: {
                    name: true,
                    email: true,
                    image: true,
                    plan: true,
                    credits: true,
                    isUnlimited: true,
                    createdAt: true,
                    lastLoginAt: true,
                },
            }),
            // Total projects
            prisma.project.count({
                where: { userId },
            }),
            // Projects by status
            prisma.project.groupBy({
                by: ['status'],
                where: { userId },
                _count: { id: true },
            }),
            // Total pages across all projects
            prisma.page.count({
                where: { project: { userId } },
            }),
            // Completed pages
            prisma.page.count({
                where: {
                    project: { userId },
                    status: 'COMPLETED',
                },
            }),
            // Usage by action (last 30 days)
            prisma.usageLog.groupBy({
                by: ['action'],
                where: {
                    userId,
                    success: true,
                    createdAt: { gte: thirtyDaysAgo },
                },
                _sum: { credits: true },
                _count: { id: true },
            }),
            // Recent activity (last 10)
            prisma.usageLog.findMany({
                where: { userId },
                orderBy: { createdAt: 'desc' },
                take: 10,
                select: {
                    id: true,
                    action: true,
                    endpoint: true,
                    credits: true,
                    success: true,
                    createdAt: true,
                },
            }),
        ]);

        // Calculate account age
        const accountAgeMs = Date.now() - new Date(user?.createdAt || Date.now()).getTime();
        const accountAgeDays = Math.floor(accountAgeMs / (24 * 60 * 60 * 1000));

        // Calculate total credits used
        const totalCreditsUsed = usageByAction.reduce(
            (sum, item) => sum + (item._sum.credits || 0),
            0
        );

        // Format projects by status
        const projectsBreakdown = projectsByStatus.reduce((acc, item) => {
            acc[item.status] = item._count.id;
            return acc;
        }, {} as Record<string, number>);

        // Format usage by action
        const usageBreakdown = usageByAction.reduce((acc, item) => {
            acc[item.action] = {
                count: item._count.id,
                credits: item._sum.credits || 0,
            };
            return acc;
        }, {} as Record<string, { count: number; credits: number }>);

        return NextResponse.json({
            user: {
                name: user?.name,
                email: user?.email,
                image: user?.image,
                plan: user?.plan,
                credits: user?.credits,
                isUnlimited: user?.isUnlimited ?? false,
                memberSince: user?.createdAt,
                lastLogin: user?.lastLoginAt,
                accountAgeDays,
            },
            projects: {
                total: projectCount,
                breakdown: projectsBreakdown,
            },
            pages: {
                total: totalPages,
                completed: completedPages,
                processingRate: totalPages > 0
                    ? Math.round((completedPages / totalPages) * 100)
                    : 0,
            },
            usage: {
                totalCreditsUsed,
                breakdown: usageBreakdown,
                period: '30 days',
            },
            recentActivity,
        });
    } catch (error) {
        logger.error('User stats error', error);
        return NextResponse.json(
            { error: 'Failed to fetch statistics' },
            { status: 500 }
        );
    }
}
