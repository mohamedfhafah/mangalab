import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';
import type { Session } from 'next-auth';
import type { Plan } from '@prisma/client';

type ProxySession = Session & {
    user: {
        id: string;
        name: string;
        email: string;
        image?: string;
        plan: Plan;
        credits: number;
        isUnlimited: boolean;
        isAdmin?: boolean;
    };
};

const authMock = vi.hoisted(() => vi.fn<() => Promise<ProxySession | null>>());

vi.mock('next-auth', () => ({
    default: () => ({
        auth: authMock,
    }),
}));

import { proxy } from './proxy';

const createRequest = (path: string, method: string = 'GET') => ({
    nextUrl: new URL(`http://localhost${path}`),
    method,
    url: `http://localhost${path}`,
}) as unknown as NextRequest;

describe('proxy route protection', () => {
    const baseUser: ProxySession['user'] = {
        id: 'user-1',
        name: 'User',
        email: 'user@example.com',
        plan: 'FREE',
        credits: 0,
        isUnlimited: false,
        isAdmin: false,
    };
    const baseSession: ProxySession = {
        user: baseUser,
        expires: '2026-01-01T00:00:00.000Z',
    };

    beforeEach(() => {
        authMock.mockReset();
    });

    it('redirects unauthenticated users from protected pages', async () => {
        authMock.mockResolvedValue(null);
        const response = await proxy(createRequest('/characters'));

        expect(response.status).toBe(307);
        expect(response.headers.get('location')).toContain('/login');
    });

    it('redirects non-admin users from diagnostics', async () => {
        authMock.mockResolvedValue(baseSession);
        const response = await proxy(createRequest('/diagnostics'));

        expect(response.status).toBe(307);
        expect(response.headers.get('location')).toContain('/dashboard');
    });

    it('allows authenticated users to access protected pages', async () => {
        authMock.mockResolvedValue(baseSession);
        const response = await proxy(createRequest('/characters'));

        expect(response.status).toBe(200);
    });
});
