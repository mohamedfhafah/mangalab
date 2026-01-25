import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { isValidCsrf } from '@/lib/security/csrf';

const logger = createLogger('user-update');

export async function PATCH(request: NextRequest) {
    try {
        if (!isValidCsrf(request)) {
            return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
        }

        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        const body = await request.json();
        const { name } = body;

        if (!name || name.trim().length < 2) {
            return NextResponse.json(
                { error: 'Name must be at least 2 characters' },
                { status: 400 }
            );
        }

        const user = await prisma.user.update({
            where: { id: userId },
            data: { name: name.trim() },
            select: {
                id: true,
                name: true,
                email: true,
                plan: true,
                credits: true,
            },
        });

        return NextResponse.json({ user });
    } catch (error) {
        logger.error('User update error', error);
        return NextResponse.json(
            { error: 'Failed to update user' },
            { status: 500 }
        );
    }
}
