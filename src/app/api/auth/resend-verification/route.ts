import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { generateVerificationToken, sendVerificationEmail } from '@/lib/comms/email';
import { withRateLimit } from '@/lib/security/rate-limit';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('resend-verification');

/**
 * Resend verification email
 * POST /api/auth/resend-verification
 * Body: { email: string }
 */
export async function POST(request: NextRequest) {
    // Rate limit to prevent abuse
    const rateLimitError = await withRateLimit('/api/auth/resend-verification');
    if (rateLimitError) return rateLimitError;

    try {
        const { email } = await request.json();

        if (!email) {
            return NextResponse.json(
                { error: 'Email is required' },
                { status: 400 }
            );
        }

        const user = await prisma.user.findUnique({
            where: { email },
            select: {
                id: true,
                name: true,
                email: true,
                emailVerified: true
            },
        });

        // For security, always return success even if user doesn't exist
        if (!user) {
            return NextResponse.json({
                success: true,
                message: 'If an account exists with this email, a verification link will be sent.',
            });
        }

        if (user.emailVerified) {
            return NextResponse.json({
                success: true,
                message: 'This email is already verified. You can log in.',
            });
        }

        // Generate new token
        const token = generateVerificationToken();
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        await prisma.user.update({
            where: { id: user.id },
            data: {
                emailVerificationToken: token,
                emailVerificationExpires: expires,
            },
        });

        await sendVerificationEmail(user.email, user.name, token);

        return NextResponse.json({
            success: true,
            message: 'Verification email sent! Please check your inbox.',
        });

    } catch (error) {
        logger.error('Resend verification error', error);
        return NextResponse.json(
            { error: 'Failed to resend verification email' },
            { status: 500 }
        );
    }
}
