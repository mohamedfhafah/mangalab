import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { getClientIp, logSecurityEvent } from '@/lib/security';
import { PASSWORD_REGEX } from '@/lib/auth';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { isValidCsrf } from '@/lib/security/csrf';

const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string()
        .min(8, 'New password must be at least 8 characters')
        .regex(PASSWORD_REGEX, 'Password must contain uppercase, lowercase, number, and special character'),
});

export async function POST(request: NextRequest) {
    try {
        if (!isValidCsrf(request)) {
            return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
        }

        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId, session } = authResult;
        const currentSessionId = (session.user as { sessionId?: string }).sessionId ?? null;

        const body = await request.json();
        const result = changePasswordSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: result.error.issues[0].message },
                { status: 400 }
            );
        }

        const { currentPassword, newPassword } = result.data;

        // Get user with password
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { password: true },
        });

        if (!user?.password) {
            return NextResponse.json(
                { error: 'Cannot change password for OAuth accounts' },
                { status: 400 }
            );
        }

        // Verify current password
        const isValid = await bcrypt.compare(currentPassword, user.password);
        if (!isValid) {
            return NextResponse.json(
                { error: 'Current password is incorrect' },
                { status: 400 }
            );
        }

        // Check new password is different
        if (currentPassword === newPassword) {
            return NextResponse.json(
                { error: 'New password must be different from current password' },
                { status: 400 }
            );
        }

        // Hash and update password
        const hashedPassword = await bcrypt.hash(newPassword, 12);
        await prisma.user.update({
            where: { id: userId },
            data: { password: hashedPassword },
        });

        const now = new Date();
        const sessionWhere: {
            userId: string;
            revokedAt: null;
            expiresAt: { gt: Date };
            id?: { not: string };
        } = {
            userId,
            revokedAt: null,
            expiresAt: { gt: now },
        };

        if (currentSessionId) {
            sessionWhere.id = { not: currentSessionId };
        }

        const revokedSessions = await prisma.userSession.updateMany({
            where: sessionWhere,
            data: {
                revokedAt: now,
                revokedReason: 'PASSWORD_CHANGED',
            },
        });

        const ipAddress = await getClientIp();
        await logSecurityEvent({
            type: 'PASSWORD_CHANGED',
            ipAddress,
            userId,
            reason: 'Password updated',
        });

        if (revokedSessions.count > 0) {
            await logSecurityEvent({
                type: 'SESSION_REVOKED',
                ipAddress,
                userId,
                reason: 'Other sessions revoked after password change',
            });
        }

        return NextResponse.json({ message: 'Password changed successfully' });
    } catch (error) {
        console.error('Password change error:', error);
        return NextResponse.json(
            { error: 'Failed to change password' },
            { status: 500 }
        );
    }
}
