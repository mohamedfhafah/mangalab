import { NextResponse, type NextRequest } from 'next/server';
import { csrfCookieName, generateCsrfToken } from '@/lib/security/csrf';

export async function GET(_request: NextRequest) {
    const token = generateCsrfToken();
    const response = NextResponse.json({ token });

    response.cookies.set({
        name: csrfCookieName,
        value: token,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60,
    });

    return response;
}
