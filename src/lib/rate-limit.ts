import { NextResponse } from 'next/server';
import { auth } from './auth';
import {
    getClientIp,
    generateFingerprint,
    isBlocked,
    checkRateLimit,
    detectAbuse,
    logSecurityEvent,
    blockEntity
} from './security';

type RateLimitTier = 'anonymous' | 'authenticated' | 'pro' | 'proPlus' | 'registration' | 'passwordReset' | 'login';

/**
 * Rate limiting wrapper for API routes
 * Returns an error response if rate limited, or null if allowed
 */
export async function withRateLimit(
    endpoint: string,
    options: {
        requireAuth?: boolean;
        skipOnDev?: boolean;
    } = {}
): Promise<NextResponse | null> {
    // Skip in development if specified
    if (options.skipOnDev && process.env.NODE_ENV === 'development') {
        return null;
    }

    const ip = await getClientIp();
    const fingerprint = await generateFingerprint();
    const session = await auth();
    const userId = session?.user?.id;

    // Check if blocked
    const blocked = await isBlocked(ip, fingerprint, userId);
    if (blocked) {
        await logSecurityEvent({
            type: 'BLOCKED',
            ipAddress: ip,
            fingerprint,
            userId,
            reason: `Blocked access attempt to ${endpoint}`,
        });
        return NextResponse.json(
            { error: 'Access denied' },
            { status: 403 }
        );
    }

    // Detect abuse
    const abuseCheck = await detectAbuse(ip, fingerprint, userId);
    if (abuseCheck.suspicious) {
        await logSecurityEvent({
            type: 'SUSPICIOUS_ACTIVITY',
            ipAddress: ip,
            fingerprint,
            userId,
            reason: abuseCheck.reason || 'Suspicious activity detected',
        });

        // Auto-block for 1 hour if very suspicious
        if (abuseCheck.reason === 'Request rate too high') {
            await blockEntity('IP', ip, 'Rate abuse', 60 * 60 * 1000);
            return NextResponse.json(
                { error: 'Too many requests. You have been temporarily blocked.' },
                { status: 429 }
            );
        }
    }

    // Determine rate limit tier
    let tier: RateLimitTier = 'anonymous';
    if (session?.user) {
        const plan = (session.user.plan as string)?.toUpperCase();
        if (plan === 'PRO_PLUS') {
            tier = 'proPlus';
        } else if (plan === 'PRO') {
            tier = 'pro';
        } else {
            tier = 'authenticated';
        }
    }

    // Check rate limit
    const rateLimitKey = `${endpoint}:${userId || ip}`;
    const rateLimit = await checkRateLimit(rateLimitKey, tier);

    if (!rateLimit.allowed) {
        await logSecurityEvent({
            type: 'RATE_LIMIT_EXCEEDED',
            ipAddress: ip,
            fingerprint,
            userId,
            reason: `Rate limit exceeded for ${endpoint}`,
        });

        return NextResponse.json(
            {
                error: 'Rate limit exceeded. Please try again later.',
                retryAfter: Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000),
            },
            {
                status: 429,
                headers: {
                    'X-RateLimit-Remaining': '0',
                    'X-RateLimit-Reset': rateLimit.resetAt.toISOString(),
                    'Retry-After': String(Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)),
                }
            }
        );
    }

    // Add rate limit headers for successful requests
    // (caller should merge these into their response)
    return null; // Allowed
}

/**
 * Quick rate limit check for simple endpoints
 */
export async function quickRateLimit(
    identifier: string,
    maxRequests: number = 10,
    windowMs: number = 60000
): Promise<boolean> {
    // Simple in-memory rate limit (for serverless, use Redis in production)
    const now = Date.now();
    const windowStart = now - windowMs;

    // This is a simplified version - in production use Redis or similar
    const rateLimitKey = `quick:${identifier}`;
    const rateLimit = await checkRateLimit(rateLimitKey, 'authenticated');

    return rateLimit.allowed;
}
