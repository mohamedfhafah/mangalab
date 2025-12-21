import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, getClientIp, logSecurityEvent } from '@/lib/security';
import { createPasswordResetToken, sendPasswordResetEmail } from '@/lib/email';

const forgotPasswordSchema = z.object({
    email: z.string().email('Invalid email address'),
});

/**
 * POST /api/auth/forgot-password
 * 
 * Request a password reset email.
 * Rate limited to 3 requests per hour per IP (passwordReset tier).
 * Always returns success to prevent email enumeration.
 */
export async function POST(req: NextRequest) {
    // Rate limit: 3 requests per hour per IP
    const ip = await getClientIp();
    const rateLimit = await checkRateLimit(`password-reset:${ip}`, 'passwordReset');

    if (!rateLimit.allowed) {
        await logSecurityEvent({
            type: 'RATE_LIMIT_EXCEEDED',
            ipAddress: ip,
            reason: 'Password reset rate limit exceeded',
        });
        return NextResponse.json(
            { error: 'Too many password reset requests. Please try again later.' },
            {
                status: 429,
                headers: { 'Retry-After': String(Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)) }
            }
        );
    }

    try {
        const body = await req.json();
        const validation = forgotPasswordSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const { email } = validation.data;

        // Create reset token (returns success even if user doesn't exist - prevents enumeration)
        const result = await createPasswordResetToken(email);

        if (result.token && result.name) {
            // Send the email
            await sendPasswordResetEmail(email, result.name, result.token);
            console.log(`[FORGOT_PASSWORD] Reset email sent to ${email}`);
        } else {
            // User not found or OAuth-only, log but don't reveal to client
            console.log(`[FORGOT_PASSWORD] No action for ${email} (not found or OAuth)`);
        }

        // Always return success to prevent email enumeration
        return NextResponse.json({
            success: true,
            message: 'If an account exists with that email, we sent a password reset link.',
        });

    } catch (error) {
        console.error('[FORGOT_PASSWORD_ERROR]', error);
        return NextResponse.json(
            { error: 'Failed to process request' },
            { status: 500 }
        );
    }
}
