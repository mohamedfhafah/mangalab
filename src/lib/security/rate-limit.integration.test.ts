import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => vi.fn());
const securityMocks = vi.hoisted(() => ({
    getClientIp: vi.fn(),
    generateFingerprint: vi.fn(),
    isBlocked: vi.fn(),
    detectAbuse: vi.fn(),
    checkRateLimit: vi.fn(),
    logSecurityEvent: vi.fn(),
    blockEntity: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
    auth: authMock,
}));

vi.mock('./index', () => securityMocks);

import { quickRateLimit, withRateLimit } from './rate-limit';

describe('rate-limit', () => {
    const baseUser = {
        id: 'user-1',
        name: 'Test User',
        email: 'user@example.com',
        plan: 'PRO_PLUS',
        credits: 0,
        isUnlimited: false,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        securityMocks.getClientIp.mockResolvedValue('203.0.113.1');
        securityMocks.generateFingerprint.mockResolvedValue('fp');
        securityMocks.isBlocked.mockResolvedValue(false);
        securityMocks.detectAbuse.mockResolvedValue({ suspicious: false });
        securityMocks.checkRateLimit.mockResolvedValue({
            allowed: true,
            remaining: 1,
            resetAt: new Date(Date.now() + 60000),
        });
        authMock.mockResolvedValue(null);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('skips rate limiting in development when configured', async () => {
        vi.stubEnv('NODE_ENV', 'development');
        const result = await withRateLimit('/api/test', { skipOnDev: true });

        expect(result).toBeNull();
        expect(securityMocks.getClientIp).not.toHaveBeenCalled();
    });

    it('returns 403 when blocked', async () => {
        securityMocks.isBlocked.mockResolvedValue(true);
        const response = await withRateLimit('/api/test');

        expect(response?.status).toBe(403);
        expect(securityMocks.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
            type: 'BLOCKED',
            reason: expect.stringContaining('/api/test'),
        }));
    });

    it('returns 429 and blocks on abusive rate spikes', async () => {
        securityMocks.detectAbuse.mockResolvedValue({
            suspicious: true,
            reason: 'Request rate too high',
        });

        const response = await withRateLimit('/api/test');
        expect(response?.status).toBe(429);
        expect(securityMocks.blockEntity).toHaveBeenCalled();
    });

    it('returns 429 when rate limited and sets headers', async () => {
        const resetAt = new Date(Date.now() + 30000);
        securityMocks.checkRateLimit.mockResolvedValue({
            allowed: false,
            remaining: 0,
            resetAt,
        });

        const response = await withRateLimit('/api/test');
        expect(response?.status).toBe(429);
        expect(response?.headers.get('Retry-After')).toBeTruthy();
    });

    it('passes pro tier to rate limit checks', async () => {
        authMock.mockResolvedValue({ user: baseUser });

        await withRateLimit('/api/test');

        expect(securityMocks.checkRateLimit).toHaveBeenCalledWith('/api/test:user-1', 'proPlus');
    });

    it('quickRateLimit returns allowed state', async () => {
        securityMocks.checkRateLimit.mockResolvedValueOnce({
            allowed: false,
            remaining: 0,
            resetAt: new Date(),
        });

        await expect(quickRateLimit('quick-test')).resolves.toBe(false);
    });
});
