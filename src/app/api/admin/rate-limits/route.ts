import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('admin-rate-limits');

// GET /api/admin/rate-limits - Current rate limit status
export async function GET() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { isAdmin: true },
        });

        if (!user?.isAdmin) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

        // Get active rate limits (within current window)
        const rateLimits = await prisma.rateLimit.findMany({
            where: {
                windowStart: { gte: oneHourAgo },
            },
            orderBy: { count: 'desc' },
            take: 100,
        });

        // Group by type (ip vs user)
        const grouped = rateLimits.reduce((acc, limit) => {
            const isUser = limit.key.startsWith('user:');
            const type = isUser ? 'users' : 'ips';

            if (!acc[type]) acc[type] = [];
            acc[type].push({
                ...limit,
                identifier: limit.key.replace(/^(user:|ip:)/, ''),
            });

            return acc;
        }, {} as Record<string, (typeof rateLimits[0] & { identifier: string })[]>);

        return NextResponse.json({
            totalActive: rateLimits.length,
            byType: {
                ips: grouped.ips?.length || 0,
                users: grouped.users?.length || 0,
            },
            topIps: (grouped.ips || []).slice(0, 20),
            topUsers: (grouped.users || []).slice(0, 20),
        });
    } catch (error) {
        logger.error('Rate limits error', error);
        return NextResponse.json(
            { error: 'Failed to fetch rate limits' },
            { status: 500 }
        );
    }
}
