import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';
import type { Session } from 'next-auth';

const authMock = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());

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
        authMock.mockResolvedValue({ user: { id: 'user-1', isAdmin: false } });
        const response = await proxy(createRequest('/diagnostics'));

        expect(response.status).toBe(307);
        expect(response.headers.get('location')).toContain('/dashboard');
    });

    it('allows authenticated users to access protected pages', async () => {
        authMock.mockResolvedValue({ user: { id: 'user-1', isAdmin: false } });
        const response = await proxy(createRequest('/characters'));

        expect(response.status).toBe(200);
    });
});
