import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { getClientIp, logSecurityEvent } from '@/lib/security';

type RouteContext = {
    params: {
        id: string;
    };
};

export async function DELETE(_request: Request, { params }: RouteContext) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) return authResult.response;

        const { userId } = authResult;
        const sessionId = params.id;

        if (!sessionId) {
            return NextResponse.json({ error: 'Session id is required' }, { status: 400 });
        }

        const sessionRecord = await prisma.userSession.findFirst({
            where: { id: sessionId, userId },
            select: { id: true },
        });

        if (!sessionRecord) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        await prisma.userSession.update({
            where: { id: sessionId },
            data: {
                revokedAt: new Date(),
                revokedReason: 'USER_REVOKED',
            },
        });

        const ipAddress = await getClientIp();
        await logSecurityEvent({
            type: 'SESSION_REVOKED',
            ipAddress,
            userId,
            reason: 'Session revoked by user',
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to revoke session', error);
        return NextResponse.json({ error: 'Failed to revoke session' }, { status: 500 });
    }
}
