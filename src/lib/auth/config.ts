import type { NextAuthConfig } from 'next-auth';
import type { Plan } from '@prisma/client';

// Define the "Plan" type locally if import fails in Edge, or use generic
// But usually type imports are fine.

export const authConfig = {
    // Ensure handlers respond on Next.js API route (default for client)
    basePath: '/api/auth',
    pages: {
        signIn: '/login',
        error: '/login',
    },
    session: {
        strategy: 'jwt',
        maxAge: 30 * 24 * 60 * 60, // 30 days
    },
    providers: [], // Configured in auth.ts (Node.js runtime only)
    callbacks: {
        async session({ session, token }) {
            if (token && session.user) {
                // Cast to extended user type (defined in next-auth.d.ts)
                const user = session.user as {
                    id?: string;
                    plan?: Plan;
                    credits?: number;
                    isUnlimited?: boolean;
                    isAdmin?: boolean;
                    hasPassword?: boolean;
                    sessionId?: string;
                };
                user.id = token.id as string;
                user.plan = token.plan as Plan;
                user.credits = token.credits as number;
                user.isUnlimited = token.isUnlimited as boolean;
                user.isAdmin = token.isAdmin as boolean;
                user.hasPassword = token.hasPassword as boolean | undefined;
                user.sessionId = token.sessionId as string | undefined;
            }
            return session;
        },
        // We do NOT include the JWT callback here because it uses Prisma.
        // It will be included in the full config in auth.ts.
        // The Middleware/Proxy only needs to READ the session, not create/refresh tokens from DB.
    },
} satisfies NextAuthConfig;
