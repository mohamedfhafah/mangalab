import NextAuth from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { sendWelcomeNotification } from './notifications';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import GitHub from 'next-auth/providers/github';
import bcrypt from 'bcryptjs';
import { prisma } from './prisma';
import type { Plan } from '@prisma/client';

// Password validation regex
// At least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

export const SALT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
    // PrismaAdapter types are compatible but TypeScript needs explicit assertion
    // due to minor version differences between @auth/prisma-adapter and next-auth
    adapter: PrismaAdapter(prisma) as unknown as typeof PrismaAdapter extends (client: unknown) => infer R ? R : never,
    session: {
        strategy: 'jwt',
        maxAge: 30 * 24 * 60 * 60, // 30 days
    },
    pages: {
        signIn: '/login',
        error: '/login',
    },
    providers: [
        Google({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            // Email account linking disabled for security - accounts must use same OAuth provider
        }),
        GitHub({
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET!,
            // Email account linking disabled for security - accounts must use same OAuth provider
        }),
        Credentials({
            name: 'credentials',
            credentials: {
                email: { label: 'Email', type: 'email' },
                password: { label: 'Password', type: 'password' },
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    throw new Error('Email and password are required');
                }

                const email = credentials.email as string;
                const password = credentials.password as string;

                const user = await prisma.user.findUnique({
                    where: { email },
                });

                if (!user || !user.password) {
                    throw new Error('Invalid email or password');
                }

                const isPasswordValid = await verifyPassword(password, user.password);

                if (!isPasswordValid) {
                    throw new Error('Invalid email or password');
                }

                // Update last login
                await prisma.user.update({
                    where: { id: user.id },
                    data: { lastLoginAt: new Date() },
                });

                return {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    image: user.image ?? undefined,
                };
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user, trigger, session }) {
            // Initial login - populate token with user data
            if (user) {
                token.id = user.id;
                // Fetch initial user data from DB
                const dbUser = await prisma.user.findUnique({
                    where: { id: user.id },
                    select: { plan: true, credits: true, isUnlimited: true, isAdmin: true },
                });
                if (dbUser) {
                    token.plan = dbUser.plan;
                    token.credits = dbUser.credits;
                    token.isUnlimited = dbUser.isUnlimited;
                    token.isAdmin = dbUser.isAdmin;
                }
                token.lastFetched = Date.now();
            }

            // Handle explicit session updates (e.g., after credit purchase)
            // This allows forcing a refresh from client via update({ trigger: 'update' })
            if (trigger === 'update' && session) {
                if (session.name) token.name = session.name;
                if (session.credits !== undefined) token.credits = session.credits;
                if (session.plan) token.plan = session.plan;
                if (session.isUnlimited !== undefined) token.isUnlimited = session.isUnlimited;
                // Mark as freshly updated
                token.lastFetched = Date.now();
            }

            // PERFORMANCE OPTIMIZATION: Only fetch user data every 5 minutes
            // This reduces DB queries from every request to ~1 per 5 min per user
            // Trade-off: UI may show stale credits for up to 5 min (API always checks DB)
            const JWT_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
            const lastFetched = token.lastFetched as number | undefined;
            const shouldRefresh = !lastFetched || (Date.now() - lastFetched > JWT_CACHE_TTL);

            if (token.id && shouldRefresh && trigger !== 'update') {
                const dbUser = await prisma.user.findUnique({
                    where: { id: token.id as string },
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        image: true,
                        plan: true,
                        credits: true,
                        isUnlimited: true,
                        isAdmin: true,
                    },
                });

                if (dbUser) {
                    token.plan = dbUser.plan;
                    token.credits = dbUser.credits;
                    token.isUnlimited = dbUser.isUnlimited;
                    token.isAdmin = dbUser.isAdmin;
                    token.name = dbUser.name;
                    token.email = dbUser.email;
                    token.picture = dbUser.image;
                    token.lastFetched = Date.now();
                }
            }

            return token;
        },
        async session({ session, token }) {
            if (token && session.user) {
                session.user.id = token.id as string;
                session.user.plan = token.plan as Plan;
                session.user.credits = token.credits as number;
                session.user.isUnlimited = token.isUnlimited as boolean;
                session.user.isAdmin = token.isAdmin as boolean;
            }
            return session;
        },
    },
    events: {
        async signIn({ user, isNewUser }) {
            if (isNewUser && user.id) {
                // New user via OAuth - set default credits
                await prisma.user.update({
                    where: { id: user.id },
                    data: { credits: 3 },
                });

                // Send welcome notification
                await sendWelcomeNotification(user.id, user.name || 'User');
            }
        },
    },
});
