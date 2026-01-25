import crypto from 'crypto';
import type { NextRequest } from 'next/server';

const CSRF_COOKIE_NAME = 'csrf_token';
const CSRF_HEADER_NAME = 'x-csrf-token';
const TOKEN_BYTES = 32;

export function generateCsrfToken(): string {
    return crypto.randomBytes(TOKEN_BYTES).toString('hex');
}

export function getCsrfCookie(request: NextRequest): string | null {
    return request.cookies.get(CSRF_COOKIE_NAME)?.value ?? null;
}

export function getCsrfHeader(request: NextRequest): string | null {
    return request.headers.get(CSRF_HEADER_NAME);
}

export function isValidCsrf(request: NextRequest): boolean {
    const cookieToken = getCsrfCookie(request);
    const headerToken = getCsrfHeader(request);

    if (!cookieToken || !headerToken) {
        return false;
    }

    if (cookieToken.length !== headerToken.length) {
        return false;
    }

    return crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
}

export const csrfCookieName = CSRF_COOKIE_NAME;
