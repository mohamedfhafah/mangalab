import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';

export async function GET() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) return authResult.response;

        const { userId, session } = authResult;
        const currentSessionId = (session.user as { sessionId?: string }).sessionId ?? null;
        const now = new Date();

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { password: true },
        });

        if (currentSessionId) {
            await prisma.userSession.updateMany({
                where: {
                    id: currentSessionId,
                    userId,
                    revokedAt: null,
                    expiresAt: { gt: now },
                },
                data: { lastActiveAt: now },
            });
        }

        const sessions = await prisma.userSession.findMany({
            where: {
                userId,
                revokedAt: null,
                expiresAt: { gt: now },
            },
            orderBy: { lastActiveAt: 'desc' },
            select: {
                id: true,
                createdAt: true,
                lastActiveAt: true,
                expiresAt: true,
                ipAddress: true,
                userAgent: true,
            },
        });

        return NextResponse.json({
            hasPassword: !!user?.password,
            currentSessionId,
            sessions,
        });
    } catch (error) {
        console.error('Failed to fetch security settings', error);
        return NextResponse.json({ error: 'Failed to fetch security settings' }, { status: 500 });
    }
}
