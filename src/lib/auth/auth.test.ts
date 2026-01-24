import { beforeEach, describe, expect, it, vi } from 'vitest';

const nextAuthState = vi.hoisted(() => ({ config: null as null | Record<string, unknown> }));
const prismaMock = vi.hoisted(() => ({
    user: {
        findUnique: vi.fn(),
        update: vi.fn(),
    },
    userSession: {
        create: vi.fn(),
    },
}));
const securityMock = vi.hoisted(() => ({
    checkRateLimit: vi.fn(),
    getClientIp: vi.fn(),
    getUserAgent: vi.fn(),
    logSecurityEvent: vi.fn(),
}));
const sendWelcomeNotificationMock = vi.hoisted(() => vi.fn());

vi.mock('next-auth', () => ({
    default: (config: Record<string, unknown>) => {
        nextAuthState.config = config;
        return {
            handlers: {},
            auth: vi.fn(),
            signIn: vi.fn(),
            signOut: vi.fn(),
        };
    },
}));

vi.mock('@auth/prisma-adapter', () => ({
    PrismaAdapter: vi.fn(() => ({})),
}));

vi.mock('next-auth/providers/google', () => ({
    default: (options: Record<string, unknown>) => ({ id: 'google', options }),
}));

vi.mock('next-auth/providers/github', () => ({
    default: (options: Record<string, unknown>) => ({ id: 'github', options }),
}));

vi.mock('next-auth/providers/credentials', () => ({
    default: (options: Record<string, unknown>) => ({ id: 'credentials', ...options }),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

vi.mock('@/lib/security', () => securityMock);

vi.mock('@/lib/comms/notifications', () => ({
    sendWelcomeNotification: sendWelcomeNotificationMock,
}));

import { PASSWORD_REGEX, hashPassword, verifyPassword } from './index';

// Type for JWT callback result
interface TokenResult {
    id?: string;
    name?: string;
    email?: string;
    picture?: string | null;
    plan?: string;
    credits?: number;
    isUnlimited?: boolean;
    isAdmin?: boolean;
    lastFetched?: number;
}

function getAuthConfig() {
    if (!nextAuthState.config) {
        throw new Error('NextAuth config was not captured');
    }
    return nextAuthState.config as {
        callbacks?: {
            jwt?: (args: { token: TokenResult; user?: { id: string }; trigger?: string; session?: Partial<TokenResult> }) => Promise<TokenResult>;
        };
        events?: Record<string, (...args: unknown[]) => Promise<void>>;
        providers?: Array<Record<string, unknown>>;
    };
}

describe('auth', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        securityMock.getClientIp.mockResolvedValue('127.0.0.1');
        securityMock.getUserAgent.mockResolvedValue('Test Agent');
        securityMock.checkRateLimit.mockResolvedValue({
            allowed: true,
            remaining: 1,
            resetAt: new Date(),
        });
        securityMock.logSecurityEvent.mockResolvedValue(undefined);
        prismaMock.userSession.create.mockResolvedValue({ id: 'session-1' });
    });

    it('validates password strength', () => {
        expect(PASSWORD_REGEX.test('Aa1!aaaa')).toBe(true);
        expect(PASSWORD_REGEX.test('weakpass')).toBe(false);
        expect(PASSWORD_REGEX.test('NoNumber!')).toBe(false);
    });

    it('hashes and verifies passwords', async () => {
        const password = 'Str0ngPass!';
        const hash = await hashPassword(password);
        await expect(verifyPassword(password, hash)).resolves.toBe(true);
        await expect(verifyPassword('wrong', hash)).resolves.toBe(false);
    });

    it('authorizes valid credentials and updates last login', async () => {
        const config = getAuthConfig();
        const credentialsProvider = config.providers?.find(p => p.id === 'credentials');
        if (!credentialsProvider) throw new Error('Credentials provider missing');

        const authorize = credentialsProvider.authorize as (credentials: Record<string, unknown>) => Promise<Record<string, unknown>>;
        const hashed = await hashPassword('Str0ngPass!');

        prismaMock.user.findUnique.mockResolvedValue({
            id: 'user-1',
            email: 'user@example.com',
            name: 'User',
            password: hashed,
            image: null,
        });
        prismaMock.user.update.mockResolvedValue({ id: 'user-1' });

        const result = await authorize({ email: 'user@example.com', password: 'Str0ngPass!' });

        expect(result.id).toBe('user-1');
        expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'user-1' },
        }));
    });

    it('blocks login when rate limit is exceeded', async () => {
        const config = getAuthConfig();
        const credentialsProvider = config.providers?.find(p => p.id === 'credentials');
        if (!credentialsProvider) throw new Error('Credentials provider missing');

        securityMock.checkRateLimit.mockResolvedValue({
            allowed: false,
            remaining: 0,
            resetAt: new Date(),
        });

        const authorize = credentialsProvider.authorize as (credentials: Record<string, unknown>) => Promise<Record<string, unknown>>;

        await expect(authorize({ email: 'user@example.com', password: 'Str0ngPass!' }))
            .rejects.toThrow('Too many login attempts');

        expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
        expect(securityMock.logSecurityEvent).toHaveBeenCalled();
    });

    it('rejects missing or invalid credentials', async () => {
        const config = getAuthConfig();
        const credentialsProvider = config.providers?.find(p => p.id === 'credentials');
        if (!credentialsProvider) throw new Error('Credentials provider missing');

        const authorize = credentialsProvider.authorize as (credentials: Record<string, unknown>) => Promise<Record<string, unknown>>;
        await expect(authorize({})).rejects.toThrow('Email and password are required');

        prismaMock.user.findUnique.mockResolvedValue({
            id: 'user-1',
            email: 'user@example.com',
            name: 'User',
            password: await hashPassword('Str0ngPass!'),
            image: null,
        });
        await expect(authorize({ email: 'user@example.com', password: 'WrongPass1!' })).rejects.toThrow('Invalid email or password');
    });

    it('hydrates token data in jwt callback', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        prismaMock.user.findUnique.mockResolvedValue({
            plan: 'PRO',
            credits: 42,
            isUnlimited: false,
            isAdmin: true,
        });

        const token = {};
        const result = await jwt({ token, user: { id: 'user-1' } });

        expect(result.plan).toBe('PRO');
        expect(result.credits).toBe(42);
        expect(result.isUnlimited).toBe(false);
    });

    it('updates token fields on session update trigger', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        prismaMock.user.findUnique.mockResolvedValue({
            id: 'user-1',
            name: 'User',
            email: 'user@example.com',
            image: null,
            plan: 'PRO',
            credits: 10,
            isUnlimited: false,
            isAdmin: false,
        });

        const result = await jwt({
            token: { id: 'user-1', lastFetched: Date.now() },
            trigger: 'update',
            session: { name: 'New Name', credits: 99, plan: 'PRO_PLUS', isUnlimited: true },
        });

        expect(result.name).toBe('New Name');
        expect(result.credits).toBe(99);
        expect(result.plan).toBe('PRO_PLUS');
        expect(result.isUnlimited).toBe(true);
    });

    it('runs welcome flow for new OAuth users', async () => {
        const config = getAuthConfig();
        const signIn = config.events?.signIn;
        if (!signIn) throw new Error('signIn event missing');

        await signIn({ user: { id: 'user-1', name: 'User' }, isNewUser: true });

        expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'user-1' },
            data: { credits: 3 },
        }));
        expect(sendWelcomeNotificationMock).toHaveBeenCalledWith('user-1', 'User');
    });

    // ===== Token Refresh Logic Tests (lines 118-146) =====

    it('refreshes token from DB when cache TTL expires', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        // Simulate expired cache (6 minutes ago = past 5 min TTL)
        const expiredTime = Date.now() - (6 * 60 * 1000);

        prismaMock.user.findUnique.mockResolvedValue({
            id: 'user-1',
            name: 'Updated Name',
            email: 'updated@example.com',
            image: 'https://example.com/new-avatar.png',
            plan: 'PRO_PLUS',
            credits: 500,
            isUnlimited: true,
            isAdmin: true,
        });

        const result = await jwt({
            token: {
                id: 'user-1',
                lastFetched: expiredTime,
                plan: 'FREE',
                credits: 0,
            },
            // No trigger = normal token refresh
        });

        // Should have fetched from DB and updated token
        expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
            where: { id: 'user-1' },
            select: expect.objectContaining({
                plan: true,
                credits: true,
                isUnlimited: true,
                isAdmin: true,
            }),
        });
        expect(result.plan).toBe('PRO_PLUS');
        expect(result.credits).toBe(500);
        expect(result.isUnlimited).toBe(true);
        expect(result.isAdmin).toBe(true);
        expect(result.name).toBe('Updated Name');
        expect(result.email).toBe('updated@example.com');
        expect(result.picture).toBe('https://example.com/new-avatar.png');
        expect(result.lastFetched).toBeGreaterThan(expiredTime);
    });

    it('handles DB returning null gracefully during refresh', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        // User was deleted from DB
        prismaMock.user.findUnique.mockResolvedValue(null);

        const expiredTime = Date.now() - (10 * 60 * 1000);
        const result = await jwt({
            token: {
                id: 'deleted-user',
                lastFetched: expiredTime,
                plan: 'PRO',
                credits: 100,
            },
        });

        // Should preserve existing token data when user not found
        expect(result.plan).toBe('PRO');
        expect(result.credits).toBe(100);
        // lastFetched should NOT be updated (no successful refresh)
        expect(result.lastFetched).toBe(expiredTime);
    });

    it('skips DB refresh when cache is fresh', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        // Fresh cache (1 minute ago = within 5 min TTL)
        const freshTime = Date.now() - (1 * 60 * 1000);

        const result = await jwt({
            token: {
                id: 'user-1',
                lastFetched: freshTime,
                plan: 'FREE',
                credits: 10,
            },
        });

        // Should NOT call DB
        expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
        // Token should be unchanged
        expect(result.plan).toBe('FREE');
        expect(result.credits).toBe(10);
    });

    it('refreshes from DB when lastFetched is undefined', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        prismaMock.user.findUnique.mockResolvedValue({
            id: 'user-1',
            name: 'Test',
            email: 'test@example.com',
            image: null,
            plan: 'PRO',
            credits: 200,
            isUnlimited: false,
            isAdmin: false,
        });

        // No lastFetched = should trigger refresh
        const result = await jwt({
            token: { id: 'user-1' },
        });

        expect(prismaMock.user.findUnique).toHaveBeenCalled();
        expect(result.plan).toBe('PRO');
        expect(result.credits).toBe(200);
        expect(result.lastFetched).toBeDefined();
    });

    it('skips DB refresh on update trigger even with expired cache', async () => {
        const config = getAuthConfig();
        const jwt = config.callbacks?.jwt;
        if (!jwt) throw new Error('JWT callback missing');

        const expiredTime = Date.now() - (10 * 60 * 1000);

        const result = await jwt({
            token: {
                id: 'user-1',
                lastFetched: expiredTime,
            },
            trigger: 'update',
            session: { credits: 50 },
        });

        // Should NOT call DB because trigger is 'update'
        expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
        expect(result.credits).toBe(50);
    });
});
