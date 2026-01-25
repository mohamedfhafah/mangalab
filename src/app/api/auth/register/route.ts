import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { hashPassword, PASSWORD_REGEX } from '@/lib/auth';
import { checkRateLimit, getClientIp, logSecurityEvent } from '@/lib/security';
import { verifyCaptcha } from '@/lib/security/captcha';
import { validateEmail } from '@/lib/security/disposable-emails';
import { generateVerificationToken, sendVerificationEmail } from '@/lib/comms/email';
import { isValidCsrf } from '@/lib/security/csrf';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('register');

const registerSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z.string().email('Invalid email address'),
    password: z.string().regex(PASSWORD_REGEX, 'Password does not meet requirements'),
    age: z.number().min(13).max(120).nullable().optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).nullable().optional(),
    captchaToken: z.string().nullable().optional(),
});

export async function POST(request: NextRequest) {
    if (!isValidCsrf(request)) {
        return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
    }

    // Strict rate limit: 5 registrations per hour per IP (prevents credit farming)
    const ip = await getClientIp();
    const rateLimit = await checkRateLimit(`register:${ip}`, 'registration');

    if (!rateLimit.allowed) {
        await logSecurityEvent({
            type: 'RATE_LIMIT_EXCEEDED',
            ipAddress: ip,
            reason: 'Registration rate limit exceeded',
        });
        return NextResponse.json(
            {
                error: 'Too many registration attempts. Please try again later.',
                retryAfter: Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000),
            },
            {
                status: 429,
                headers: { 'Retry-After': String(Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)) }
            }
        );
    }

    try {
        const body = await request.json();

        // Validate input
        const result = registerSchema.safeParse(body);
        if (!result.success) {
            return NextResponse.json(
                { error: result.error.issues[0].message },
                { status: 400 }
            );
        }

        const { name, email, password, age, gender, captchaToken } = result.data;

        const captchaRequired = Boolean(process.env.RECAPTCHA_SECRET_KEY);
        if (captchaRequired && !captchaToken) {
            await logSecurityEvent({
                type: 'CAPTCHA_REQUIRED',
                ipAddress: ip,
                reason: 'Missing CAPTCHA token during registration',
            });
            return NextResponse.json(
                { error: 'CAPTCHA verification required' },
                { status: 400 }
            );
        }

        // Block disposable/temp emails
        const emailValidation = validateEmail(email);
        if (!emailValidation.valid) {
            return NextResponse.json(
                { error: emailValidation.error },
                { status: 400 }
            );
        }

        // Verify CAPTCHA if token provided (required when CAPTCHA is configured)
        if (captchaToken) {
            const captchaResult = await verifyCaptcha(captchaToken);
            if (!captchaResult.success) {
                return NextResponse.json(
                    { error: 'Security verification failed. Please try again.' },
                    { status: 400 }
                );
            }
        }

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
            where: { email },
        });

        if (existingUser) {
            return NextResponse.json(
                { error: 'An account with this email already exists' },
                { status: 409 }
            );
        }

        // Hash password
        const hashedPassword = await hashPassword(password);

        const requireEmailVerification = process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
        const verificationToken = requireEmailVerification ? generateVerificationToken() : null;
        const verificationExpires = requireEmailVerification
            ? new Date(Date.now() + 24 * 60 * 60 * 1000)
            : null; // 24 hours

        // Create user - grant credits immediately if verification is disabled
        const user = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
                age: age ?? null,
                gender: gender ?? null,
                credits: requireEmailVerification ? 0 : 3, // Grant credits immediately in dev, or after verification in prod
                emailVerificationToken: verificationToken,
                emailVerificationExpires: verificationExpires,
                emailVerified: requireEmailVerification ? null : new Date(), // Auto-verify in dev mode
            },
            select: {
                id: true,
                name: true,
                email: true,
                plan: true,
                credits: true,
                createdAt: true,
            },
        });

        if (requireEmailVerification && verificationToken) {
            // Send verification email
            const emailResult = await sendVerificationEmail(email, name, verificationToken);
            if (!emailResult.success) {
                logger.warn('Failed to send verification email', emailResult.error);
                // Don't fail registration if email fails, user can resend
            }
        }

        return NextResponse.json(
            {
                message: requireEmailVerification
                    ? 'Account created! Please check your email to verify your account and receive your free credits.'
                    : 'Account created! You can start using your account now.',
                user,
                requiresVerification: requireEmailVerification,
            },
            { status: 201 }
        );
    } catch (error) {
        logger.error('Registration error', error);
        return NextResponse.json(
            { error: 'Something went wrong. Please try again.' },
            { status: 500 }
        );
    }
}
