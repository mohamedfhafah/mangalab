import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const resendSendMock = vi.hoisted(() => vi.fn());
const resendConstructorMock = vi.hoisted(() =>
    vi.fn(function Resend() {
        return {
            emails: {
                send: resendSendMock,
            },
        };
    })
);
const prismaMock = vi.hoisted(() => ({
    user: {
        findFirst: vi.fn(),
        update: vi.fn(),
        findUnique: vi.fn(),
    },
}));

vi.mock('resend', () => ({
    Resend: resendConstructorMock,
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

import {
    generateVerificationToken,
    resendVerificationEmail,
    sendPasswordResetEmail,
    sendVerificationEmail,
    verifyEmailToken,
} from './email';

const originalEnv = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
};

function restoreEnv() {
    if (originalEnv.RESEND_API_KEY === undefined) {
        delete process.env.RESEND_API_KEY;
    } else {
        process.env.RESEND_API_KEY = originalEnv.RESEND_API_KEY;
    }

    if (originalEnv.EMAIL_FROM === undefined) {
        delete process.env.EMAIL_FROM;
    } else {
        process.env.EMAIL_FROM = originalEnv.EMAIL_FROM;
    }

    if (originalEnv.NEXTAUTH_URL === undefined) {
        delete process.env.NEXTAUTH_URL;
    } else {
        process.env.NEXTAUTH_URL = originalEnv.NEXTAUTH_URL;
    }
}

describe('email', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        restoreEnv();
    });

    afterEach(() => {
        restoreEnv();
    });

    it('generates verification tokens', () => {
        const token = generateVerificationToken();
        expect(token).toMatch(/^[a-f0-9]{64}$/);
    });

    it('skips sending verification email when Resend is not configured', async () => {
        delete process.env.RESEND_API_KEY;

        const result = await sendVerificationEmail('user@example.com', 'User', 'token-1');

        expect(result).toEqual({ success: true });
        expect(resendSendMock).not.toHaveBeenCalled();
    });

    it('sends verification email when configured', async () => {
        process.env.RESEND_API_KEY = 'test-key';
        resendSendMock.mockResolvedValue({ id: 'email-1' });

        const result = await sendVerificationEmail('user@example.com', 'User', 'token-1');

        expect(result.success).toBe(true);
        expect(resendSendMock).toHaveBeenCalledTimes(1);
        const payload = resendSendMock.mock.calls[0]?.[0];
        expect(payload.to).toBe('user@example.com');
        expect(payload.subject).toContain('Verify');
        expect(payload.html).toContain('token-1');
    });

    it('returns an error when verification email fails', async () => {
        process.env.RESEND_API_KEY = 'test-key';
        resendSendMock.mockRejectedValue(new Error('send failed'));

        const result = await sendVerificationEmail('user@example.com', 'User', 'token-1');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Failed to send verification email');
    });

    it('verifies email tokens and updates users', async () => {
        prismaMock.user.findFirst.mockResolvedValue({ id: 'user-1' });
        prismaMock.user.update.mockResolvedValue({ id: 'user-1' });

        const result = await verifyEmailToken('token-1');

        expect(result).toEqual({ success: true, userId: 'user-1' });
        expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'user-1' },
            data: expect.objectContaining({
                emailVerified: expect.any(Date),
                emailVerificationToken: null,
                emailVerificationExpires: null,
                credits: { increment: 3 },
            }),
        }));
    });

    it('rejects invalid verification tokens', async () => {
        prismaMock.user.findFirst.mockResolvedValue(null);

        const result = await verifyEmailToken('token-1');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid or expired verification link');
    });

    it('resends verification email for unverified users', async () => {
        process.env.RESEND_API_KEY = 'test-key';
        prismaMock.user.findUnique.mockResolvedValue({
            email: 'user@example.com',
            name: 'User',
            emailVerified: null,
        });
        prismaMock.user.update.mockResolvedValue({ id: 'user-1' });
        resendSendMock.mockResolvedValue({ id: 'email-2' });

        const result = await resendVerificationEmail('user-1');

        expect(result.success).toBe(true);
        expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'user-1' },
            data: expect.objectContaining({
                emailVerificationToken: expect.any(String),
                emailVerificationExpires: expect.any(Date),
            }),
        }));
        expect(resendSendMock).toHaveBeenCalled();
    });

    it('returns error when resending for unknown users', async () => {
        prismaMock.user.findUnique.mockResolvedValue(null);

        const result = await resendVerificationEmail('missing');

        expect(result.success).toBe(false);
        expect(result.error).toBe('User not found');
    });

    it('returns error when resending for verified users', async () => {
        prismaMock.user.findUnique.mockResolvedValue({
            email: 'user@example.com',
            name: 'User',
            emailVerified: new Date(),
        });

        const result = await resendVerificationEmail('user-1');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Email already verified');
    });

    it('skips sending password reset email when Resend is not configured', async () => {
        delete process.env.RESEND_API_KEY;

        const result = await sendPasswordResetEmail('user@example.com', 'User', 'token-1');

        expect(result.success).toBe(true);
        expect(resendSendMock).not.toHaveBeenCalled();
    });

    it('sends password reset email when configured', async () => {
        process.env.RESEND_API_KEY = 'test-key';
        resendSendMock.mockResolvedValue({ id: 'email-3' });

        const result = await sendPasswordResetEmail('user@example.com', 'User', 'token-2');

        expect(result.success).toBe(true);
        expect(resendSendMock).toHaveBeenCalledTimes(1);
        const payload = resendSendMock.mock.calls[0]?.[0];
        expect(payload.subject).toContain('Reset');
        expect(payload.html).toContain('token-2');
    });

    it('returns an error when password reset email fails', async () => {
        process.env.RESEND_API_KEY = 'test-key';
        resendSendMock.mockRejectedValue(new Error('reset failed'));

        const result = await sendPasswordResetEmail('user@example.com', 'User', 'token-3');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Failed to send password reset email');
    });
});

// ===== Password Reset Token Tests (lines 228-287) =====
import { createPasswordResetToken, resetPasswordWithToken } from './email';

describe('password reset tokens', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('createPasswordResetToken', () => {
        it('creates token for user with password', async () => {
            prismaMock.user.findUnique.mockResolvedValue({
                id: 'user-1',
                name: 'Test User',
                password: 'hashed-password',
            });
            prismaMock.user.update.mockResolvedValue({ id: 'user-1' });

            const result = await createPasswordResetToken('test@example.com');

            expect(result.success).toBe(true);
            expect(result.token).toBeDefined();
            expect(result.token).toMatch(/^[a-f0-9]{64}$/);
            expect(result.name).toBe('Test User');
            expect(prismaMock.user.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 'user-1' },
                    data: expect.objectContaining({
                        passwordResetToken: expect.any(String),
                        passwordResetExpires: expect.any(Date),
                    }),
                })
            );
        });

        it('returns success without token for non-existent user (prevents enumeration)', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            const result = await createPasswordResetToken('nonexistent@example.com');

            expect(result.success).toBe(true);
            expect(result.token).toBeUndefined();
            expect(result.name).toBeUndefined();
            expect(prismaMock.user.update).not.toHaveBeenCalled();
        });

        it('returns success without token for OAuth user (no password)', async () => {
            prismaMock.user.findUnique.mockResolvedValue({
                id: 'oauth-user',
                name: 'OAuth User',
                password: null, // OAuth account has no password
            });

            const result = await createPasswordResetToken('oauth@example.com');

            expect(result.success).toBe(true);
            expect(result.token).toBeUndefined();
            expect(prismaMock.user.update).not.toHaveBeenCalled();
        });

        it('normalizes email to lowercase', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            await createPasswordResetToken('TEST@EXAMPLE.COM');

            expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { email: 'test@example.com' },
                })
            );
        });
    });

    describe('resetPasswordWithToken', () => {
        it('resets password with valid token', async () => {
            prismaMock.user.findFirst.mockResolvedValue({
                id: 'user-1',
                passwordResetToken: 'valid-token',
                passwordResetExpires: new Date(Date.now() + 1000 * 60 * 30), // 30 min future
            });
            prismaMock.user.update.mockResolvedValue({ id: 'user-1' });

            const result = await resetPasswordWithToken('valid-token', 'NewP@ssw0rd!');

            expect(result.success).toBe(true);
            expect(result.error).toBeUndefined();
            expect(prismaMock.user.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 'user-1' },
                    data: expect.objectContaining({
                        password: expect.any(String), // Hashed password
                        passwordResetToken: null,
                        passwordResetExpires: null,
                    }),
                })
            );
        });

        it('rejects invalid token', async () => {
            prismaMock.user.findFirst.mockResolvedValue(null);

            const result = await resetPasswordWithToken('invalid-token', 'NewP@ssw0rd!');

            expect(result.success).toBe(false);
            expect(result.error).toBe('Invalid or expired reset link');
            expect(prismaMock.user.update).not.toHaveBeenCalled();
        });

        it('rejects expired token', async () => {
            // Simulated by returning null (query includes expiration check)
            prismaMock.user.findFirst.mockResolvedValue(null);

            const result = await resetPasswordWithToken('expired-token', 'NewP@ssw0rd!');

            expect(result.success).toBe(false);
            expect(result.error).toBe('Invalid or expired reset link');
        });
    });
});
