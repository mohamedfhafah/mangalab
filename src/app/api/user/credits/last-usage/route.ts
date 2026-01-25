import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('credits-last-usage');

export async function GET() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        const lastUsage = await prisma.usageLog.findFirst({
            where: {
                userId,
                success: true,
                credits: { gt: 0 },
            },
            orderBy: { createdAt: 'desc' },
            select: {
                action: true,
                credits: true,
                createdAt: true,
                projectId: true,
                project: {
                    select: {
                        name: true,
                    },
                },
            },
        });

        if (!lastUsage) {
            return NextResponse.json({ lastUsage: null });
        }

        return NextResponse.json({
            lastUsage: {
                action: lastUsage.action,
                credits: lastUsage.credits,
                createdAt: lastUsage.createdAt,
                projectId: lastUsage.projectId,
                projectName: lastUsage.project?.name ?? null,
            },
        });
    } catch (error) {
        logger.error('Failed to fetch last credit usage', error);
        return NextResponse.json({ error: 'Failed to fetch last usage' }, { status: 500 });
    }
}
