import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import NextAuth from 'next-auth';
import { authConfig } from '@/lib/auth/config';

const { auth } = NextAuth(authConfig);

/**
 * Proxy (formerly middleware) for centralized route protection.
 * Next.js 16+ uses "proxy" instead of "middleware".
 * 
 * ⚠️ HOSTING COMPATIBILITY WARNING:
 * This proxy feature requires Next.js 16+ edge runtime support.
 * Verified compatible with: Vercel, Cloudflare Workers, AWS Lambda@Edge
 * May NOT work on: Traditional Node.js hosting without edge support
 * Fallback: Individual route auth checks are implemented in API handlers
 * 
 * Protects:
 * - /dashboard/* - User dashboard routes
 * - /api/* - API routes (except auth and upload endpoints)
 * 
 * Public routes:
 * - / - Home page
 * - /login, /register - Auth pages
 * - /api/auth/* - NextAuth endpoints
 * - /pricing, /about, /contact - Marketing pages
 * - /read/* - Public reader
 * - Static assets
 * 
 * IMPORTANT: POST requests to /api/projects are skipped to allow large file uploads
 * without body size limits interfering.
 */

// Routes that require authentication
const protectedRoutes = [
    '/dashboard',
    '/projects',
    '/characters',
    '/admin',
    '/diagnostics',
    '/settings',
    '/profile',
    '/credits',
    '/notifications',
    '/billing', // Added billing page
];

const adminRoutes = [
    '/admin',
    '/diagnostics',
];

const allowedRegisterPlans = new Set(['free', 'pro', 'pro_plus']);

// API routes that require authentication (excluding auth endpoints)
const protectedApiRoutes = [
    '/api/projects',
    '/api/admin',
    '/api/credits',
    '/api/notifications',
    '/api/user',
    '/api/billing',
];

// Public routes that don't require auth
const _publicRoutes = [
    '/',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/pricing',
    '/about',
    '/contact',
    '/features',
    '/privacy',
    '/terms',
    '/read',
];

// Next.js 16+ uses 'proxy' instead of 'middleware'
export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const method = request.method;

    // Skip proxy for static assets and Next.js internals
    if (
        pathname.startsWith('/_next') ||
        pathname.startsWith('/static') ||
        pathname.startsWith('/uploads') ||
        pathname.includes('.') // Files with extensions (images, etc.)
    ) {
        return NextResponse.next();
    }

    // Skip auth endpoints (NextAuth handles these)
    if (pathname.startsWith('/api/auth')) {
        return NextResponse.next();
    }

    if (pathname === '/register') {
        const plan = request.nextUrl.searchParams.get('plan');
        const normalizedPlan = plan?.toLowerCase() ?? null;
        const hasUnexpectedParams = Array.from(request.nextUrl.searchParams.keys())
            .some((key) => key !== 'plan');

        if (hasUnexpectedParams || (normalizedPlan && !allowedRegisterPlans.has(normalizedPlan))) {
            return NextResponse.redirect(new URL('/register', request.url));
        }

        if (normalizedPlan && normalizedPlan !== plan) {
            const cleanUrl = new URL('/register', request.url);
            cleanUrl.searchParams.set('plan', normalizedPlan);
            return NextResponse.redirect(cleanUrl);
        }
    }

    // CRITICAL: Skip proxy for file upload endpoints to avoid body size/parsing issues
    // POST/PUT to /api/projects/* handles file uploads via FormData
    if (pathname.startsWith('/api/projects') && (method === 'POST' || method === 'PUT')) {
        return NextResponse.next();
    }

    // Check if route is protected
    const isProtectedRoute = protectedRoutes.some(route => pathname.startsWith(route));
    const isProtectedApi = protectedApiRoutes.some(route => pathname.startsWith(route));

    if (isProtectedRoute || isProtectedApi) {
        const session = await auth();

        if (!session?.user) {
            // For API routes, return 401 JSON
            if (isProtectedApi) {
                return NextResponse.json(
                    { error: 'Unauthorized' },
                    { status: 401 }
                );
            }

            // For page routes, redirect to login
            const loginUrl = new URL('/login', request.url);
            loginUrl.searchParams.set('callbackUrl', pathname);
            return NextResponse.redirect(loginUrl);
        }

        // Admin routes - check if user has admin role
        if (adminRoutes.some(route => pathname.startsWith(route))) {
            const isAdmin = (session.user as { isAdmin?: boolean }).isAdmin === true;
            if (!isAdmin) {
                // Redirect non-admin users to dashboard
                return NextResponse.redirect(new URL('/dashboard', request.url));
            }
        }
    }

    // Redirect authenticated users away from auth pages
    if (pathname === '/login' || pathname === '/register') {
        const session = await auth();
        if (session?.user) {
            return NextResponse.redirect(new URL('/dashboard', request.url));
        }
    }

    // For public routes or authenticated users, continue
    return NextResponse.next();
}

// Configure which routes the proxy runs on
export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         */
        '/((?!_next/static|_next/image|favicon.ico).*)',
    ],
};
