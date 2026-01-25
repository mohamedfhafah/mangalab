import { beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'crypto';

type RateLimitRecord = { key: string; count: number; windowStart: Date };

const headersMock = vi.hoisted(() => vi.fn());
const rateLimitStore = vi.hoisted(() => new Map<string, RateLimitRecord>());
const mockPrisma = vi.hoisted(() => ({
    rateLimit: {
        findUnique: vi.fn(async ({ where: { key } }: { where: { key: string } }) => {
            return rateLimitStore.get(key) || null;
        }),
        upsert: vi.fn(async ({ where: { key }, create }: { where: { key: string }; create: { key: string; count: number; windowStart: Date } }) => {
            const record = { key, count: create.count, windowStart: create.windowStart };
            rateLimitStore.set(key, record);
            return record;
        }),
        update: vi.fn(async ({ where: { key }, data }: { where: { key: string }; data: { count: { increment: number } } }) => {
            const record = rateLimitStore.get(key);
            if (!record) throw new Error('Rate limit record missing');
            const updated = { ...record, count: record.count + data.count.increment };
            rateLimitStore.set(key, updated);
            return updated;
        }),
    },
    usageLog: {
        count: vi.fn(),
        groupBy: vi.fn(),
        create: vi.fn(),
    },
    blockedEntity: {
        findFirst: vi.fn(),
        upsert: vi.fn(),
    },
    securityEvent: {
        create: vi.fn(),
    },
}));

vi.mock('next/headers', () => ({
    headers: headersMock,
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: mockPrisma,
}));

import {
    blockEntity,
    checkRateLimit,
    detectAbuse,
    generateFingerprint,
    getClientIp,
    isBlocked,
    logSecurityEvent,
    validateFileUpload,
} from './index';

const createHeaders = (values: Record<string, string>) => new Headers(values);

describe('security', () => {
    beforeEach(() => {
        rateLimitStore.clear();
        vi.clearAllMocks();
        headersMock.mockResolvedValue(createHeaders({}));
    });

    it('resolves client IP from forwarded headers', async () => {
        headersMock.mockResolvedValue(createHeaders({
            'x-forwarded-for': '203.0.113.1, 70.41.3.18',
            'x-real-ip': '198.51.100.2',
        }));
        await expect(getClientIp()).resolves.toBe('203.0.113.1');
    });

    it('falls back to x-real-ip when no forwarded-for', async () => {
        headersMock.mockResolvedValue(createHeaders({ 'x-real-ip': '198.51.100.2' }));
        await expect(getClientIp()).resolves.toBe('198.51.100.2');
    });

    it('defaults to localhost IP when headers are missing', async () => {
        headersMock.mockResolvedValue(createHeaders({}));
        await expect(getClientIp()).resolves.toBe('127.0.0.1');
    });

    it('generates deterministic fingerprint from headers', async () => {
        headersMock.mockResolvedValue(createHeaders({
            'x-forwarded-for': '203.0.113.1',
            'user-agent': 'Mozilla/5.0',
            'accept-language': 'en-US',
            'accept-encoding': 'gzip',
        }));

        const fingerprintData = '203.0.113.1|Mozilla/5.0|en-US|gzip';
        const expected = crypto.createHash('sha256').update(fingerprintData).digest('hex');
        await expect(generateFingerprint()).resolves.toBe(expected);
    });

    it('validates file uploads by size and type', () => {
        const validPdf = { size: 1024, type: 'application/pdf' } as File;
        expect(validateFileUpload(validPdf, 'pdf')).toEqual({ valid: true });

        const tooLargePdf = { size: 51 * 1024 * 1024, type: 'application/pdf' } as File;
        expect(validateFileUpload(tooLargePdf, 'pdf').valid).toBe(false);

        const wrongType = { size: 1024, type: 'image/png' } as File;
        expect(validateFileUpload(wrongType, 'pdf').valid).toBe(false);
    });

    it('marks entities as blocked when record exists', async () => {
        mockPrisma.blockedEntity.findFirst.mockResolvedValue({ id: 'block-1' });
        await expect(isBlocked('203.0.113.1', 'fp', 'user-1')).resolves.toBe(true);
    });

    it('queries USER blocks by userId when provided', async () => {
        mockPrisma.blockedEntity.findFirst.mockResolvedValue(null);

        await isBlocked('203.0.113.1', undefined, 'user-1');

        expect(mockPrisma.blockedEntity.findFirst).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({
                AND: expect.arrayContaining([
                    expect.objectContaining({
                        OR: expect.arrayContaining([
                            { type: 'USER', value: 'user-1' },
                        ]),
                    }),
                ]),
            }),
        }));
    });

    it('queries USER blocks by email when provided', async () => {
        mockPrisma.blockedEntity.findFirst.mockResolvedValue(null);

        await isBlocked('203.0.113.1', undefined, 'user-1', 'user@example.com');

        expect(mockPrisma.blockedEntity.findFirst).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({
                AND: expect.arrayContaining([
                    expect.objectContaining({
                        OR: expect.arrayContaining([
                            { type: 'USER', value: 'user@example.com' },
                        ]),
                    }),
                ]),
            }),
        }));
    });

    it('creates new rate limit windows and increments counts', async () => {
        const first = await checkRateLimit('rate:key', 'anonymous');
        expect(first.allowed).toBe(true);
        expect(first.remaining).toBe(19);

        const second = await checkRateLimit('rate:key', 'anonymous');
        expect(second.allowed).toBe(true);
        expect(second.remaining).toBe(18);
    });

    it('blocks when rate limit is exceeded', async () => {
        rateLimitStore.set('rate:key', {
            key: 'rate:key',
            count: 20,
            windowStart: new Date(),
        });

        const result = await checkRateLimit('rate:key', 'anonymous');
        expect(result.allowed).toBe(false);
        expect(result.remaining).toBe(0);
    });

    it('resets rate limits when the window expires', async () => {
        const now = Date.now();
        rateLimitStore.set('rate:key', {
            key: 'rate:key',
            count: 10,
            windowStart: new Date(now - (60 * 60 * 1000) - 1000),
        });

        const result = await checkRateLimit('rate:key', 'anonymous');
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(19);
    });

    it('detects abuse for failed requests', async () => {
        mockPrisma.usageLog.count.mockResolvedValueOnce(51);
        const result = await detectAbuse('203.0.113.1', 'fp');
        expect(result).toEqual({ suspicious: true, reason: 'Too many failed requests' });
    });

    it('detects abuse for shared fingerprints', async () => {
        mockPrisma.usageLog.count.mockResolvedValueOnce(0);
        mockPrisma.usageLog.groupBy.mockResolvedValueOnce([{}, {}, {}, {}]);
        const result = await detectAbuse('203.0.113.1', 'fp');
        expect(result).toEqual({ suspicious: true, reason: 'Multiple accounts detected' });
    });

    it('detects abuse for rapid requests', async () => {
        mockPrisma.usageLog.count.mockResolvedValueOnce(0);
        mockPrisma.usageLog.groupBy.mockResolvedValueOnce([]);
        mockPrisma.usageLog.count.mockResolvedValueOnce(21);
        const result = await detectAbuse('203.0.113.1', 'fp');
        expect(result).toEqual({ suspicious: true, reason: 'Request rate too high' });
    });

    it('logs security events and blocks entities', async () => {
        await logSecurityEvent({
            type: 'BLOCKED',
            ipAddress: '203.0.113.1',
            userId: 'user-1',
            reason: 'Test',
        });
        expect(mockPrisma.securityEvent.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                user: { connect: { id: 'user-1' } },
            }),
        }));

        await blockEntity('IP', '203.0.113.1', 'Test block', 1000);
        expect(mockPrisma.blockedEntity.upsert).toHaveBeenCalled();
    });

    // ===== Additional Coverage Tests =====

    it('returns user agent from headers', async () => {
        headersMock.mockResolvedValue(createHeaders({
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        }));

        const { getUserAgent } = await import('./index');
        const result = await getUserAgent();

        expect(result).toBe('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');
    });

    it('returns null when user agent is missing', async () => {
        headersMock.mockResolvedValue(createHeaders({}));

        const { getUserAgent } = await import('./index');
        const result = await getUserAgent();

        expect(result).toBeNull();
    });

    it('returns non-suspicious when no abuse detected', async () => {
        mockPrisma.usageLog.count.mockResolvedValueOnce(5); // Low failed requests
        mockPrisma.usageLog.groupBy.mockResolvedValueOnce([{}]); // Single account
        mockPrisma.usageLog.count.mockResolvedValueOnce(10); // Low request rate

        const result = await detectAbuse('203.0.113.1', 'fp');

        expect(result).toEqual({ suspicious: false });
    });
});

// ===== logUsage Tests (lines 138-142) =====
import { logUsage } from './index';

describe('logUsage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        headersMock.mockResolvedValue(createHeaders({
            'x-forwarded-for': '203.0.113.1',
            'user-agent': 'TestAgent/1.0',
            'accept-language': 'en-US',
            'accept-encoding': 'gzip',
        }));
    });

    it('logs usage with all parameters', async () => {
        mockPrisma.usageLog.create = vi.fn().mockResolvedValue({ id: 'log-1' });

        await logUsage({
            userId: 'user-1',
            endpoint: '/api/colorize',
            action: 'COLORIZE',
            credits: 5,
            success: true,
        });

        expect(mockPrisma.usageLog.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'user-1',
                ipAddress: '203.0.113.1',
                userAgent: 'TestAgent/1.0',
                endpoint: '/api/colorize',
                action: 'COLORIZE',
                credits: 5,
                success: true,
                fingerprint: expect.any(String),
            }),
        });
    });

    it('logs usage without optional parameters', async () => {
        mockPrisma.usageLog.create = vi.fn().mockResolvedValue({ id: 'log-2' });

        await logUsage({
            endpoint: '/api/upload',
            action: 'UPLOAD',
            success: false,
        });

        expect(mockPrisma.usageLog.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: undefined,
                endpoint: '/api/upload',
                action: 'UPLOAD',
                credits: 0, // Default when not provided
                success: false,
            }),
        });
    });
});
