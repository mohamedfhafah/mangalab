import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('admin-stats');

// GET /api/admin/stats - Get dashboard statistics
export async function GET(_request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        // Check if user is admin
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { isAdmin: true },
        });

        if (!user?.isAdmin) {
            return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
        }

        const now = new Date();
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

        // Fetch all stats in parallel
        const [
            totalUsers,
            newUsersToday,
            totalProjects,
            blockedEntities,
            activeRateLimits,
            recentSecurityEvents,
            usageLogsToday,
            failedRequestsToday,
        ] = await Promise.all([
            prisma.user.count(),
            prisma.user.count({
                where: { createdAt: { gte: oneDayAgo } },
            }),
            prisma.project.count(),
            prisma.blockedEntity.count({
                where: {
                    OR: [
                        { expiresAt: null },
                        { expiresAt: { gt: now } },
                    ],
                },
            }),
            prisma.rateLimit.count({
                where: { windowStart: { gte: oneDayAgo } },
            }),
            prisma.securityEvent.count({
                where: { createdAt: { gte: oneWeekAgo } },
            }),
            prisma.usageLog.count({
                where: { createdAt: { gte: oneDayAgo } },
            }),
            prisma.usageLog.count({
                where: {
                    success: false,
                    createdAt: { gte: oneDayAgo },
                },
            }),
        ]);

        // Get security events breakdown
        const securityEventsBreakdown = await prisma.securityEvent.groupBy({
            by: ['type'],
            _count: { id: true },
            where: { createdAt: { gte: oneWeekAgo } },
        });

        // Get most recent security events
        const latestSecurityEvents = await prisma.securityEvent.findMany({
            take: 10,
            orderBy: { createdAt: 'desc' },
        });

        return NextResponse.json({
            users: {
                total: totalUsers,
                newToday: newUsersToday,
            },
            projects: {
                total: totalProjects,
            },
            security: {
                blockedEntities,
                activeRateLimits,
                securityEventsThisWeek: recentSecurityEvents,
                eventsBreakdown: securityEventsBreakdown.reduce((acc, item) => {
                    acc[item.type] = item._count.id;
                    return acc;
                }, {} as Record<string, number>),
            },
            usage: {
                requestsToday: usageLogsToday,
                failedToday: failedRequestsToday,
                successRate: usageLogsToday > 0
                    ? ((usageLogsToday - failedRequestsToday) / usageLogsToday * 100).toFixed(1)
                    : '100',
            },
            latestSecurityEvents,
        });
    } catch (error) {
        logger.error('Admin stats error', error);
        return NextResponse.json(
            { error: 'Failed to fetch statistics' },
            { status: 500 }
        );
    }
}
