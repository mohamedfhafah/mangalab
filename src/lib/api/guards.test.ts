import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => vi.fn());
const prismaMock = vi.hoisted(() => ({
    userSession: {
        findFirst: vi.fn(),
    },
    user: {
        findUnique: vi.fn(),
    },
    project: {
        findFirst: vi.fn(),
    },
}));

vi.mock('@/lib/auth', () => ({
    auth: authMock,
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

import { requireSession } from './guards';
import type { Session } from 'next-auth';

describe('requireSession', () => {
    const baseUser: Session['user'] = {
        id: 'user-1',
        name: 'Test User',
        email: 'user@example.com',
        plan: 'FREE',
        credits: 0,
        isUnlimited: false,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns unauthorized response when session is missing', async () => {
        authMock.mockResolvedValue(null);

        const result = await requireSession();

        expect('response' in result).toBe(true);
        if ('response' in result) {
            expect(result.response.status).toBe(401);
        }
    });

    it('allows session when sessionId is active', async () => {
        const user: Session['user'] = { ...baseUser, sessionId: 'sess-1' };
        authMock.mockResolvedValue({ user });
        prismaMock.userSession.findFirst.mockResolvedValue({ id: 'sess-1' });

        const result = await requireSession();

        expect('response' in result).toBe(false);
        if (!('response' in result)) {
            expect(result.userId).toBe('user-1');
        }
    });

    it('rejects revoked sessions when sessionId is missing from active list', async () => {
        const user: Session['user'] = { ...baseUser, sessionId: 'sess-1' };
        authMock.mockResolvedValue({ user });
        prismaMock.userSession.findFirst.mockResolvedValue(null);

        const result = await requireSession();

        expect('response' in result).toBe(true);
        if ('response' in result) {
            expect(result.response.status).toBe(401);
        }
    });

    it('allows session when no sessionId but user exists', async () => {
        const user: Session['user'] = { ...baseUser };
        authMock.mockResolvedValue({ user });
        prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1' });

        const result = await requireSession();

        expect('response' in result).toBe(false);
        if (!('response' in result)) {
            expect(result.userId).toBe('user-1');
        }
    });

    it('rejects session when no sessionId and user is missing', async () => {
        const user: Session['user'] = { ...baseUser };
        authMock.mockResolvedValue({ user });
        prismaMock.user.findUnique.mockResolvedValue(null);

        const result = await requireSession();

        expect('response' in result).toBe(true);
        if ('response' in result) {
            expect(result.response.status).toBe(401);
        }
    });
});
