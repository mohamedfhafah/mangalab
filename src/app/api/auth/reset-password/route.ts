import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resetPasswordWithToken } from '@/lib/comms/email';
import { PASSWORD_REGEX } from '@/lib/auth';
import { createLogger } from '@/lib/utils/logger';
import { isValidCsrf } from '@/lib/security/csrf';

const logger = createLogger('reset-password');

const resetPasswordSchema = z.object({
    token: z.string().min(1, 'Reset token is required'),
    password: z.string()
        .min(8, 'Password must be at least 8 characters')
        .regex(PASSWORD_REGEX, 'Password must contain uppercase, lowercase, number, and special character'),
    confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
});

/**
 * POST /api/auth/reset-password
 * 
 * Reset password using a valid reset token.
 */
export async function POST(req: NextRequest) {
    if (!isValidCsrf(req)) {
        return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
    }

    try {
        const body = await req.json();
        const validation = resetPasswordSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const { token, password } = validation.data;

        // Reset the password
        const result = await resetPasswordWithToken(token, password);

        if (!result.success) {
            return NextResponse.json(
                { error: result.error || 'Failed to reset password' },
                { status: 400 }
            );
        }

        logger.info(`Password reset successful for token ${token.substring(0, 8)}...`);

        return NextResponse.json({
            success: true,
            message: 'Password reset successfully. You can now log in with your new password.',
        });

    } catch (error) {
        logger.error('Reset password error', error);
        return NextResponse.json(
            { error: 'Failed to reset password' },
            { status: 500 }
        );
    }
}
