import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const requireSessionMock = vi.hoisted(() => vi.fn());
const prismaMock = vi.hoisted(() => ({
    user: {
        findUnique: vi.fn(),
        update: vi.fn(),
    },
    userSession: {
        updateMany: vi.fn(),
    },
}));
const getClientIpMock = vi.hoisted(() => vi.fn());
const logSecurityEventMock = vi.hoisted(() => vi.fn());
const bcryptMock = vi.hoisted(() => ({
    compare: vi.fn(),
    hash: vi.fn(),
}));

vi.mock('@/lib/api/guards', () => ({
    requireSession: requireSessionMock,
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

vi.mock('@/lib/security', () => ({
    getClientIp: getClientIpMock,
    logSecurityEvent: logSecurityEventMock,
}));

vi.mock('bcryptjs', () => ({
    default: bcryptMock,
}));

import { POST } from './route';

describe('change password route', () => {
    const baseUser = {
        id: 'user-1',
        name: 'Test User',
        email: 'user@example.com',
        plan: 'FREE',
        credits: 0,
        isUnlimited: false,
    };
    const csrfToken = 'csrf-token';
    const csrfCookie = `csrf_token=${csrfToken}`;

    beforeEach(() => {
        vi.clearAllMocks();
        requireSessionMock.mockResolvedValue({
            session: { user: { ...baseUser, sessionId: 'session-1' } },
            userId: 'user-1',
        });
        prismaMock.user.findUnique.mockResolvedValue({ password: 'hashed' });
        prismaMock.user.update.mockResolvedValue({ id: 'user-1' });
        prismaMock.userSession.updateMany.mockResolvedValue({ count: 1 });
        getClientIpMock.mockResolvedValue('127.0.0.1');
        bcryptMock.compare.mockResolvedValue(true);
        bcryptMock.hash.mockResolvedValue('hashed-new');
    });

    it('rejects weak passwords', async () => {
        const request = new NextRequest('http://localhost/api/user/change-password', {
            method: 'POST',
            body: JSON.stringify({
                currentPassword: 'OldPass1!',
                newPassword: 'weakpass',
            }),
            headers: {
                'content-type': 'application/json',
                'x-csrf-token': csrfToken,
                cookie: csrfCookie,
            },
        });

        const response = await POST(request);
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Password must contain uppercase');
        expect(prismaMock.user.update).not.toHaveBeenCalled();
        expect(prismaMock.userSession.updateMany).not.toHaveBeenCalled();
    });

    it('revokes other sessions after password change', async () => {
        const request = new NextRequest('http://localhost/api/user/change-password', {
            method: 'POST',
            body: JSON.stringify({
                currentPassword: 'OldPass1!',
                newPassword: 'NewPass1!',
            }),
            headers: {
                'content-type': 'application/json',
                'x-csrf-token': csrfToken,
                cookie: csrfCookie,
            },
        });

        const response = await POST(request);
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.message).toBe('Password changed successfully');

        expect(prismaMock.user.update).toHaveBeenCalledWith({
            where: { id: 'user-1' },
            data: { password: 'hashed-new' },
        });

        expect(prismaMock.userSession.updateMany).toHaveBeenCalledWith({
            where: {
                userId: 'user-1',
                revokedAt: null,
                expiresAt: { gt: expect.any(Date) },
                id: { not: 'session-1' },
            },
            data: {
                revokedAt: expect.any(Date),
                revokedReason: 'PASSWORD_CHANGED',
            },
        });

        expect(logSecurityEventMock).toHaveBeenCalledWith(expect.objectContaining({
            type: 'PASSWORD_CHANGED',
            userId: 'user-1',
        }));
        expect(logSecurityEventMock).toHaveBeenCalledWith(expect.objectContaining({
            type: 'SESSION_REVOKED',
            userId: 'user-1',
        }));
    });
});
