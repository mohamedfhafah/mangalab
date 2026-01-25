import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('admin-logs');

// GET /api/admin/logs - Paginated usage logs
export async function GET(request: NextRequest) {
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

        const searchParams = request.nextUrl.searchParams;
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '50');
        const endpoint = searchParams.get('endpoint');
        const success = searchParams.get('success');
        const dateFrom = searchParams.get('dateFrom');
        const dateTo = searchParams.get('dateTo');

        // Build where clause
        const where: Record<string, unknown> = {};

        if (endpoint) {
            where.endpoint = { contains: endpoint };
        }

        if (success !== null && success !== undefined && success !== '') {
            where.success = success === 'true';
        }

        if (dateFrom || dateTo) {
            where.createdAt = {};
            if (dateFrom) {
                (where.createdAt as Record<string, Date>).gte = new Date(dateFrom);
            }
            if (dateTo) {
                (where.createdAt as Record<string, Date>).lte = new Date(dateTo);
            }
        }

        const [logs, total] = await Promise.all([
            prisma.usageLog.findMany({
                where,
                take: limit,
                skip: (page - 1) * limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: {
                        select: { name: true, email: true },
                    },
                },
            }),
            prisma.usageLog.count({ where }),
        ]);

        return NextResponse.json({
            logs,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        logger.error('Usage logs error', error);
        return NextResponse.json(
            { error: 'Failed to fetch usage logs' },
            { status: 500 }
        );
    }
}
