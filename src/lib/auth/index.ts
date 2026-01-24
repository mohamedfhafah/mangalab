import 'server-only';
import NextAuth from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { sendWelcomeNotification } from '@/lib/comms/notifications';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import GitHub from 'next-auth/providers/github';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db/prisma';
import { authConfig } from './config';
import { checkRateLimit, getClientIp, getUserAgent, logSecurityEvent } from '@/lib/security';

// Password validation regex
// At least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

export const SALT_ROUNDS = 12;
const SESSION_MAX_AGE_MS = (authConfig.session?.maxAge ?? 30 * 24 * 60 * 60) * 1000;

export async function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
    ...authConfig,
    // PrismaAdapter types are compatible but TypeScript needs explicit assertion
    // due to minor version differences between @auth/prisma-adapter and next-auth
    adapter: PrismaAdapter(prisma) as unknown as typeof PrismaAdapter extends (client: unknown) => infer R ? R : never,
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

                const ip = await getClientIp();
                const rateLimit = await checkRateLimit(`login:${ip}`, 'login');
                if (!rateLimit.allowed) {
                    await logSecurityEvent({
                        type: 'RATE_LIMIT_EXCEEDED',
                        ipAddress: ip,
                        reason: 'Login rate limit exceeded',
                    });
                    throw new Error('Too many login attempts. Please try again later.');
                }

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
        ...authConfig.callbacks,
        async jwt({ token, user, trigger, session }) {
            const ensureSessionId = async (userId: string) => {
                if (token.sessionId) return;
                const now = new Date();
                let ipAddress: string | undefined;
                let userAgent: string | null = null;

                try {
                    ipAddress = await getClientIp();
                    userAgent = await getUserAgent();
                } catch {
                    ipAddress = undefined;
                    userAgent = null;
                }

                try {
                    const record = await prisma.userSession.create({
                        data: {
                            userId,
                            createdAt: now,
                            lastActiveAt: now,
                            expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS),
                            ipAddress,
                            userAgent,
                        },
                    });
                    token.sessionId = record.id;
                } catch (error) {
                    console.error('Failed to create user session record', error);
                }
            };

            // Initial login - populate token with user data
            if (user) {
                token.id = user.id;
                // Fetch initial user data from DB
                const dbUser = await prisma.user.findUnique({
                    where: { id: user.id },
                    select: { plan: true, credits: true, isUnlimited: true, isAdmin: true, password: true },
                });
                if (dbUser) {
                    token.plan = dbUser.plan;
                    token.credits = dbUser.credits;
                    token.isUnlimited = dbUser.isUnlimited;
                    token.isAdmin = dbUser.isAdmin;
                    token.hasPassword = !!dbUser.password;
                }
                await ensureSessionId(user.id);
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
                        password: true,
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
                    token.hasPassword = !!dbUser.password;
                    token.lastFetched = Date.now();
                }
            }

            if (token.id && !token.sessionId) {
                await ensureSessionId(token.id as string);
            }

            return token;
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
