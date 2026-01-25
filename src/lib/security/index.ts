import 'server-only';
import { prisma } from '@/lib/db/prisma';
import { headers } from 'next/headers';
import crypto from 'crypto';

// Rate limit configuration
const RATE_LIMITS = {
    anonymous: { requests: 20, windowMs: 60 * 60 * 1000 }, // 20/hour
    authenticated: { requests: 100, windowMs: 60 * 60 * 1000 }, // 100/hour
    pro: { requests: 500, windowMs: 60 * 60 * 1000 }, // 500/hour
    proPlus: { requests: 1000, windowMs: 60 * 60 * 1000 }, // 1000/hour
    // Stricter limits for sensitive operations
    registration: { requests: 5, windowMs: 60 * 60 * 1000 }, // 5/hour - prevents credit farming
    passwordReset: { requests: 3, windowMs: 60 * 60 * 1000 }, // 3/hour
    login: { requests: 10, windowMs: 15 * 60 * 1000 }, // 10/15min - prevents brute force
} as const;

// Get client IP address
export async function getClientIp(): Promise<string> {
    const headersList = await headers();
    const forwardedFor = headersList.get('x-forwarded-for');
    const realIp = headersList.get('x-real-ip');

    if (forwardedFor) {
        return forwardedFor.split(',')[0].trim();
    }

    if (realIp) {
        return realIp;
    }

    return '127.0.0.1';
}

// Get user agent
export async function getUserAgent(): Promise<string | null> {
    const headersList = await headers();
    return headersList.get('user-agent');
}

// Generate request fingerprint
export async function generateFingerprint(): Promise<string> {
    const headersList = await headers();
    const ip = await getClientIp();
    const userAgent = headersList.get('user-agent') || '';
    const acceptLanguage = headersList.get('accept-language') || '';
    const acceptEncoding = headersList.get('accept-encoding') || '';

    const fingerprintData = `${ip}|${userAgent}|${acceptLanguage}|${acceptEncoding}`;
    return crypto.createHash('sha256').update(fingerprintData).digest('hex');
}

// Check if entity is blocked
export async function isBlocked(
    ip: string,
    fingerprint?: string,
    userId?: string,
    userEmail?: string
): Promise<boolean> {
    const now = new Date();

    const userValues: Array<{ type: 'USER'; value: string }> = [];
    if (userId) {
        userValues.push({ type: 'USER', value: userId });
    }
    if (userEmail) {
        userValues.push({ type: 'USER', value: userEmail });
    }

    const blockedEntity = await prisma.blockedEntity.findFirst({
        where: {
            AND: [
                {
                    OR: [
                        { type: 'IP', value: ip },
                        ...(fingerprint ? [{ type: 'FINGERPRINT' as const, value: fingerprint }] : []),
                        ...userValues,
                    ],
                },
                {
                    OR: [
                        { expiresAt: null }, // Permanent block
                        { expiresAt: { gt: now } }, // Not expired
                    ],
                },
            ],
        },
    });

    return !!blockedEntity;
}

// Check rate limit
export async function checkRateLimit(
    key: string,
    tier: 'anonymous' | 'authenticated' | 'pro' | 'proPlus' | 'registration' | 'passwordReset' | 'login' = 'anonymous'
): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
    const limit = RATE_LIMITS[tier];
    const now = new Date();
    const windowStart = new Date(now.getTime() - limit.windowMs);

    // Get or create rate limit record
    let rateLimit = await prisma.rateLimit.findUnique({
        where: { key },
    });

    if (!rateLimit || rateLimit.windowStart < windowStart) {
        // Create new window
        rateLimit = await prisma.rateLimit.upsert({
            where: { key },
            create: { key, count: 1, windowStart: now },
            update: { count: 1, windowStart: now },
        });

        return {
            allowed: true,
            remaining: limit.requests - 1,
            resetAt: new Date(now.getTime() + limit.windowMs),
        };
    }

    // Check if limit exceeded
    if (rateLimit.count >= limit.requests) {
        return {
            allowed: false,
            remaining: 0,
            resetAt: new Date(rateLimit.windowStart.getTime() + limit.windowMs),
        };
    }

    // Increment count
    await prisma.rateLimit.update({
        where: { key },
        data: { count: { increment: 1 } },
    });

    return {
        allowed: true,
        remaining: limit.requests - rateLimit.count - 1,
        resetAt: new Date(rateLimit.windowStart.getTime() + limit.windowMs),
    };
}

// Log API usage
export async function logUsage(params: {
    userId?: string;
    endpoint: string;
    action: string;
    credits?: number;
    success: boolean;
}): Promise<void> {
    const ip = await getClientIp();
    const userAgent = await getUserAgent();
    const fingerprint = await generateFingerprint();

    await prisma.usageLog.create({
        data: {
            userId: params.userId,
            ipAddress: ip,
            userAgent,
            endpoint: params.endpoint,
            action: params.action,
            credits: params.credits || 0,
            success: params.success,
            fingerprint,
        },
    });
}

// Detect abuse patterns
export async function detectAbuse(
    ip: string,
    fingerprint: string,
    _userId?: string
): Promise<{ suspicious: boolean; reason?: string }> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Check for too many failed requests
    const failedRequests = await prisma.usageLog.count({
        where: {
            ipAddress: ip,
            success: false,
            createdAt: { gte: oneHourAgo },
        },
    });

    if (failedRequests > 50) {
        return { suspicious: true, reason: 'Too many failed requests' };
    }

    // Check for same fingerprint with multiple accounts
    if (fingerprint) {
        const accountsWithFingerprint = await prisma.usageLog.groupBy({
            by: ['userId'],
            where: {
                fingerprint,
                userId: { not: null },
                createdAt: { gte: oneDayAgo },
            },
        });

        if (accountsWithFingerprint.length > 3) {
            return { suspicious: true, reason: 'Multiple accounts detected' };
        }
    }

    // Check for rapid requests (more than 10 per minute)
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
    const rapidRequests = await prisma.usageLog.count({
        where: {
            ipAddress: ip,
            createdAt: { gte: oneMinuteAgo },
        },
    });

    if (rapidRequests > 20) {
        return { suspicious: true, reason: 'Request rate too high' };
    }

    return { suspicious: false };
}

// Log a security event
export async function logSecurityEvent(params: {
    type: 'SUSPICIOUS_ACTIVITY' | 'RATE_LIMIT_EXCEEDED' | 'CAPTCHA_REQUIRED' | 'CAPTCHA_FAILED' | 'BLOCKED' | 'SESSION_REVOKED' | 'PASSWORD_CHANGED' | 'ACCOUNT_DELETED';
    ipAddress: string;
    fingerprint?: string;
    userId?: string;
    reason: string;
}): Promise<void> {
    await prisma.securityEvent.create({
        data: {
            type: params.type,
            ipAddress: params.ipAddress,
            fingerprint: params.fingerprint,
            reason: params.reason,
            ...(params.userId ? { user: { connect: { id: params.userId } } } : {}),
        },
    });
}

// Block an entity
export async function blockEntity(
    type: 'IP' | 'FINGERPRINT' | 'USER',
    value: string,
    reason: string,
    durationMs?: number // null for permanent
): Promise<void> {
    await prisma.blockedEntity.upsert({
        where: {
            type_value: { type, value },
        },
        create: {
            type,
            value,
            reason,
            expiresAt: durationMs ? new Date(Date.now() + durationMs) : null,
        },
        update: {
            reason,
            blockedAt: new Date(),
            expiresAt: durationMs ? new Date(Date.now() + durationMs) : null,
        },
    });
}

// Validate file upload
export function validateFileUpload(
    file: File,
    type: 'pdf' | 'image'
): { valid: boolean; error?: string } {
    const limits = {
        pdf: {
            maxSize: 50 * 1024 * 1024, // 50MB
            allowedTypes: ['application/pdf'],
        },
        image: {
            maxSize: 10 * 1024 * 1024, // 10MB
            allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
    };

    const limit = limits[type];

    if (file.size > limit.maxSize) {
        return {
            valid: false,
            error: `File too large. Maximum size is ${limit.maxSize / (1024 * 1024)}MB`,
        };
    }

    if (!limit.allowedTypes.includes(file.type)) {
        return {
            valid: false,
            error: `Invalid file type. Allowed types: ${limit.allowedTypes.join(', ')}`,
        };
    }

    return { valid: true };
}
