import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { getClientIp, logSecurityEvent } from '@/lib/security';
import { isValidCsrf } from '@/lib/security/csrf';

export async function DELETE(request: NextRequest) {
    try {
        if (!isValidCsrf(request)) {
            return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
        }

        const authResult = await requireSession();
        if ('response' in authResult) return authResult.response;

        const { userId } = authResult;
        const ipAddress = await getClientIp();

        await logSecurityEvent({
            type: 'ACCOUNT_DELETED',
            ipAddress,
            userId,
            reason: 'Account deleted by user',
        });

        await prisma.user.delete({
            where: { id: userId },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to delete account', error);
        return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
    }
}
