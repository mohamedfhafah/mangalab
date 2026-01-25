import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';

export async function GET(request: NextRequest) {
    const authResult = await requireSession();
    if ('response' in authResult) {
        return authResult.response;
    }

    const { userId } = authResult;

    const { searchParams } = new URL(request.url);
    const days = parseInt(searchParams.get('days') || '7', 10);
    const validDays = [7, 30].includes(days) ? days : 7;

    try {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - validDays);
        startDate.setHours(0, 0, 0, 0);

        // Get usage logs for the period (successful operations only)
        const logs = await prisma.usageLog.findMany({
            where: {
                userId,
                createdAt: { gte: startDate },
                success: true,
            },
            orderBy: { createdAt: 'asc' },
            select: {
                credits: true,
                createdAt: true,
            },
        });

        // Group by day
        const usageByDay: Record<string, number> = {};
        const today = new Date();

        // Initialize all days with 0
        for (let i = 0; i < validDays; i++) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const key = date.toISOString().split('T')[0];
            usageByDay[key] = 0;
        }

        // Sum logs per day
        for (const log of logs) {
            const key = log.createdAt.toISOString().split('T')[0];
            if (usageByDay[key] !== undefined) {
                usageByDay[key] += log.credits;
            }
        }

        // Convert to array sorted by date
        const usage = Object.entries(usageByDay)
            .map(([date, credits]) => ({ date, credits }))
            .sort((a, b) => a.date.localeCompare(b.date));

        const totalUsed = usage.reduce((sum, day) => sum + day.credits, 0);

        return NextResponse.json({
            days: validDays,
            usage,
            totalUsed,
        });
    } catch (error) {
        console.error('Failed to fetch credit usage:', error);
        return NextResponse.json({ error: 'Failed to fetch usage' }, { status: 500 });
    }
}
