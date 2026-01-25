import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const prismaMock = vi.hoisted(() => ({
    user: {
        findUnique: vi.fn(),
        create: vi.fn(),
    },
}));
const checkRateLimitMock = vi.hoisted(() => vi.fn());
const getClientIpMock = vi.hoisted(() => vi.fn());
const logSecurityEventMock = vi.hoisted(() => vi.fn());
const verifyCaptchaMock = vi.hoisted(() => vi.fn());
const validateEmailMock = vi.hoisted(() => vi.fn());
const generateVerificationTokenMock = vi.hoisted(() => vi.fn());
const sendVerificationEmailMock = vi.hoisted(() => vi.fn());
const hashPasswordMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

vi.mock('@/lib/security', () => ({
    checkRateLimit: checkRateLimitMock,
    getClientIp: getClientIpMock,
    logSecurityEvent: logSecurityEventMock,
}));

vi.mock('@/lib/security/captcha', () => ({
    verifyCaptcha: verifyCaptchaMock,
}));

vi.mock('@/lib/security/disposable-emails', () => ({
    validateEmail: validateEmailMock,
}));

vi.mock('@/lib/comms/email', () => ({
    generateVerificationToken: generateVerificationTokenMock,
    sendVerificationEmail: sendVerificationEmailMock,
}));

vi.mock('@/lib/auth', async () => {
    const actual = await vi.importActual<typeof import('@/lib/auth')>('@/lib/auth');
    return {
        ...actual,
        hashPassword: hashPasswordMock,
    };
});

import { POST } from './route';

const originalRequireVerification = process.env.REQUIRE_EMAIL_VERIFICATION;
const originalRecaptcha = process.env.RECAPTCHA_SECRET_KEY;
const csrfToken = 'csrf-token';
const csrfCookie = `csrf_token=${csrfToken}`;

const makeRequest = (body: Record<string, unknown>) =>
    new NextRequest('http://localhost/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: {
            'content-type': 'application/json',
            'x-csrf-token': csrfToken,
            cookie: csrfCookie,
        },
    });

describe('register route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        delete process.env.RECAPTCHA_SECRET_KEY;
        checkRateLimitMock.mockResolvedValue({ allowed: true, resetAt: new Date(Date.now() + 1000) });
        getClientIpMock.mockResolvedValue('127.0.0.1');
        verifyCaptchaMock.mockResolvedValue({ success: true });
        validateEmailMock.mockReturnValue({ valid: true });
        hashPasswordMock.mockResolvedValue('hashed-password');
        prismaMock.user.findUnique.mockResolvedValue(null);
        prismaMock.user.create.mockResolvedValue({
            id: 'user-1',
            name: 'Test User',
            email: 'user@example.com',
            plan: 'FREE',
            credits: 3,
            createdAt: new Date('2026-01-01T00:00:00Z'),
        });
        generateVerificationTokenMock.mockReturnValue('token-123');
        sendVerificationEmailMock.mockResolvedValue({ success: true });
    });

    afterEach(() => {
        if (originalRequireVerification === undefined) {
            delete process.env.REQUIRE_EMAIL_VERIFICATION;
        } else {
            process.env.REQUIRE_EMAIL_VERIFICATION = originalRequireVerification;
        }

        if (originalRecaptcha === undefined) {
            delete process.env.RECAPTCHA_SECRET_KEY;
        } else {
            process.env.RECAPTCHA_SECRET_KEY = originalRecaptcha;
        }
    });

    it('returns requiresVerification when email verification is enabled', async () => {
        process.env.REQUIRE_EMAIL_VERIFICATION = 'true';

        const request = makeRequest({
            name: 'Test User',
            email: 'user@example.com',
            password: 'Password1!',
        });

        const response = await POST(request);
        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body.requiresVerification).toBe(true);
        expect(body.message).toContain('verify your account');
        expect(sendVerificationEmailMock).toHaveBeenCalledWith('user@example.com', 'Test User', 'token-123');
    });

    it('returns requiresVerification false when email verification is disabled', async () => {
        process.env.REQUIRE_EMAIL_VERIFICATION = 'false';

        const request = makeRequest({
            name: 'Test User',
            email: 'user@example.com',
            password: 'Password1!',
        });

        const response = await POST(request);
        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body.requiresVerification).toBe(false);
        expect(body.message).toContain('start using your account');
        expect(sendVerificationEmailMock).not.toHaveBeenCalled();
    });
});
