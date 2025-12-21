import { Resend } from 'resend';
import crypto from 'crypto';
import { prisma } from './prisma';

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = process.env.EMAIL_FROM || 'MangaLab <noreply@mangalab.dev>';
const APP_URL = process.env.NEXTAUTH_URL || 'http://localhost:3000';

/**
 * Generate a secure verification token
 */
export function generateVerificationToken(): string {
    return crypto.randomBytes(32).toString('hex');
}

/**
 * Send verification email to new user
 */
export async function sendVerificationEmail(
    email: string,
    name: string,
    token: string
): Promise<{ success: boolean; error?: string }> {
    const verifyUrl = `${APP_URL}/verify-email?token=${token}`;

    // Skip if Resend is not configured
    if (!process.env.RESEND_API_KEY) {
        console.warn('[EMAIL] RESEND_API_KEY not configured, skipping email send');
        console.log(`[EMAIL] Verification URL for ${email}: ${verifyUrl}`);
        return { success: true }; // Allow in dev without email
    }

    try {
        console.log(`[EMAIL] Sending verification email to ${email}...`);
        console.log(`[EMAIL] From: ${FROM_EMAIL}`);
        console.log(`[EMAIL] API Key exists: ${!!process.env.RESEND_API_KEY}`);

        const result = await resend.emails.send({
            from: FROM_EMAIL,
            to: email,
            subject: 'Verify your MangaLab account',
            html: `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verify your email</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif; background-color: #0a0a0f; color: #ffffff; margin: 0; padding: 40px 20px;">
    <div style="max-width: 480px; margin: 0 auto; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); border-radius: 16px; overflow: hidden; border: 1px solid rgba(139, 92, 246, 0.2);">
        <div style="padding: 32px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.1);">
            <h1 style="margin: 0; font-size: 24px; color: #8b5cf6;">✨ MangaLab</h1>
        </div>
        <div style="padding: 32px;">
            <h2 style="margin: 0 0 16px; font-size: 20px;">Hey ${name}! 👋</h2>
            <p style="color: #a0aec0; line-height: 1.6; margin: 0 0 24px;">
                Thanks for signing up for MangaLab! Please verify your email address to activate your account and receive your free credits.
            </p>
            <a href="${verifyUrl}" style="display: inline-block; background: linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%); color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                Verify Email Address
            </a>
            <p style="color: #718096; font-size: 14px; margin-top: 24px;">
                Or copy this link: <br>
                <span style="color: #8b5cf6; word-break: break-all;">${verifyUrl}</span>
            </p>
            <p style="color: #718096; font-size: 12px; margin-top: 24px;">
                This link expires in 24 hours. If you didn't create an account, you can ignore this email.
            </p>
        </div>
    </div>
</body>
</html>
            `,
        });

        console.log(`[EMAIL] ✅ Email sent successfully:`, result);
        return { success: true };
    } catch (error) {
        console.error('[EMAIL] ❌ Failed to send verification email:', error);
        return { success: false, error: 'Failed to send verification email' };
    }
}

/**
 * Verify a user's email with token
 */
export async function verifyEmailToken(token: string): Promise<{
    success: boolean;
    userId?: string;
    error?: string
}> {
    // Find user with this token that hasn't expired
    const user = await prisma.user.findFirst({
        where: {
            emailVerificationToken: token,
            emailVerificationExpires: { gt: new Date() },
        },
    });

    if (!user) {
        return { success: false, error: 'Invalid or expired verification link' };
    }

    // Mark email as verified and grant free credits
    await prisma.user.update({
        where: { id: user.id },
        data: {
            emailVerified: new Date(),
            emailVerificationToken: null,
            emailVerificationExpires: null,
            credits: { increment: 3 }, // Grant free credits on verification
        },
    });

    return { success: true, userId: user.id };
}

/**
 * Resend verification email
 */
export async function resendVerificationEmail(userId: string): Promise<{ success: boolean; error?: string }> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, name: true, emailVerified: true },
    });

    if (!user) {
        return { success: false, error: 'User not found' };
    }

    if (user.emailVerified) {
        return { success: false, error: 'Email already verified' };
    }

    // Generate new token
    const token = generateVerificationToken();
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await prisma.user.update({
        where: { id: userId },
        data: {
            emailVerificationToken: token,
            emailVerificationExpires: expires,
        },
    });

    return sendVerificationEmail(user.email, user.name, token);
}

/**
 * Send password reset email
 */
export async function sendPasswordResetEmail(
    email: string,
    name: string,
    token: string
): Promise<{ success: boolean; error?: string }> {
    const resetUrl = `${APP_URL}/reset-password?token=${token}`;

    // Skip if Resend is not configured
    if (!process.env.RESEND_API_KEY) {
        console.warn('[EMAIL] RESEND_API_KEY not configured, skipping email send');
        console.log(`[EMAIL] Password reset URL for ${email}: ${resetUrl}`);
        return { success: true }; // Allow in dev without email
    }

    try {
        console.log(`[EMAIL] Sending password reset email to ${email}...`);

        await resend.emails.send({
            from: FROM_EMAIL,
            to: email,
            subject: 'Reset your MangaLab password',
            html: `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset your password</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif; background-color: #0a0a0f; color: #ffffff; margin: 0; padding: 40px 20px;">
    <div style="max-width: 480px; margin: 0 auto; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); border-radius: 16px; overflow: hidden; border: 1px solid rgba(139, 92, 246, 0.2);">
        <div style="padding: 32px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.1);">
            <h1 style="margin: 0; font-size: 24px; color: #8b5cf6;">✨ MangaLab</h1>
        </div>
        <div style="padding: 32px;">
            <h2 style="margin: 0 0 16px; font-size: 20px;">Password Reset Request</h2>
            <p style="color: #a0aec0; line-height: 1.6; margin: 0 0 24px;">
                Hi ${name}, we received a request to reset your password. Click the button below to choose a new password.
            </p>
            <a href="${resetUrl}" style="display: inline-block; background: linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%); color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                Reset Password
            </a>
            <p style="color: #718096; font-size: 14px; margin-top: 24px;">
                Or copy this link: <br>
                <span style="color: #8b5cf6; word-break: break-all;">${resetUrl}</span>
            </p>
            <p style="color: #718096; font-size: 12px; margin-top: 24px;">
                This link expires in 1 hour. If you didn't request a password reset, you can ignore this email.
            </p>
        </div>
    </div>
</body>
</html>
            `,
        });

        console.log(`[EMAIL] ✅ Password reset email sent successfully to ${email}`);
        return { success: true };
    } catch (error) {
        console.error('[EMAIL] ❌ Failed to send password reset email:', error);
        return { success: false, error: 'Failed to send password reset email' };
    }
}

/**
 * Create password reset token for a user
 */
export async function createPasswordResetToken(email: string): Promise<{
    success: boolean;
    token?: string;
    name?: string;
    error?: string;
}> {
    const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
        select: { id: true, name: true, password: true },
    });

    // User not found or OAuth-only account (no password)
    if (!user || !user.password) {
        // Return success anyway to prevent email enumeration
        return { success: true };
    }

    // Generate token
    const token = generateVerificationToken();
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.user.update({
        where: { id: user.id },
        data: {
            passwordResetToken: token,
            passwordResetExpires: expires,
        },
    });

    return { success: true, token, name: user.name };
}

/**
 * Verify password reset token and reset password
 */
export async function resetPasswordWithToken(
    token: string,
    newPassword: string
): Promise<{ success: boolean; error?: string }> {
    // Find user with valid token
    const user = await prisma.user.findFirst({
        where: {
            passwordResetToken: token,
            passwordResetExpires: { gt: new Date() },
        },
    });

    if (!user) {
        return { success: false, error: 'Invalid or expired reset link' };
    }

    // Import bcrypt and hash new password
    const bcrypt = await import('bcryptjs');
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password and clear reset token
    await prisma.user.update({
        where: { id: user.id },
        data: {
            password: hashedPassword,
            passwordResetToken: null,
            passwordResetExpires: null,
        },
    });

    return { success: true };
}
