import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('series');

const CreateSeriesSchema = z.object({
    name: z.string().trim().min(1).max(100),
});

export async function GET() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const series = await prisma.series.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
            include: {
                _count: { select: { projects: true } },
            },
        });

        return NextResponse.json({
            series: series.map(entry => ({
                id: entry.id,
                name: entry.name,
                projectCount: entry._count.projects,
                updatedAt: entry.updatedAt,
            })),
        });
    } catch (error) {
        logger.error('Failed to fetch series', error);
        return NextResponse.json({ error: 'Failed to load series' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const body = await request.json();
        const result = CreateSeriesSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json({ error: 'Invalid series data' }, { status: 400 });
        }

        const name = result.data.name.trim();

        const existing = await prisma.series.findFirst({
            where: {
                userId,
                name: { equals: name, mode: 'insensitive' },
            },
        });

        if (existing) {
            return NextResponse.json({
                series: {
                    id: existing.id,
                    name: existing.name,
                },
                created: false,
            });
        }

        const series = await prisma.series.create({
            data: {
                userId,
                name,
            },
        });

        return NextResponse.json({
            series: {
                id: series.id,
                name: series.name,
            },
            created: true,
        });
    } catch (error) {
        logger.error('Failed to create series', error);
        return NextResponse.json({ error: 'Failed to create series' }, { status: 500 });
    }
}
