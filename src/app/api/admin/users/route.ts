import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { canApplyCreditDelta, parseCreditsAmount } from '@/lib/billing/credit-guards';
import { blockEntity } from '@/lib/security';

const logger = createLogger('admin-users');

/**
 * GET /api/admin/users
 * List all users with pagination and search
 */
export async function GET(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId: adminId } = authResult;

        // Check if user is admin
        const admin = await prisma.user.findUnique({
            where: { id: adminId },
            select: { isAdmin: true },
        });

        if (!admin?.isAdmin) {
            return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const page = parseInt(searchParams.get('page') || '1');
        const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 100);
        const search = searchParams.get('search') || '';
        const skip = (page - 1) * limit;

        // Build where clause
        const where = search ? {
            OR: [
                { email: { contains: search, mode: 'insensitive' as const } },
                { name: { contains: search, mode: 'insensitive' as const } },
            ],
        } : {};

        // Get users with pagination
        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    email: true,
                    image: true,
                    plan: true,
                    credits: true,
                    isAdmin: true,
                    emailVerified: true,
                    subscriptionStatus: true,
                    billingPeriod: true,
                    createdAt: true,
                    lastLoginAt: true,
                    _count: {
                        select: { projects: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            prisma.user.count({ where }),
        ]);

        return NextResponse.json({
            users: users.map(u => ({
                ...u,
                projectCount: u._count.projects,
                _count: undefined,
            })),
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit),
            },
        });

    } catch (error) {
        logger.error('Admin users error', error);
        return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }
}

/**
 * PATCH /api/admin/users
 * Update a user (credits, ban, etc.)
 */
export async function PATCH(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId: adminId } = authResult;

        // Check if user is admin
        const admin = await prisma.user.findUnique({
            where: { id: adminId },
            select: { isAdmin: true },
        });

        if (!admin?.isAdmin) {
            return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
        }

        const body = await req.json();
        const { userId, action, value } = body as {
            userId: string;
            action: 'addCredits' | 'setCredits' | 'setPlan' | 'toggleAdmin' | 'ban' | 'unban';
            value?: number | string;
        };

        if (!userId || !action) {
            return NextResponse.json({ error: 'userId and action required' }, { status: 400 });
        }

        // Get target user
        const targetUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, isAdmin: true, credits: true },
        });

        if (!targetUser) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        // Prevent admin from modifying themselves for certain actions
        if (userId === adminId && ['toggleAdmin', 'ban'].includes(action)) {
            return NextResponse.json({ error: 'Cannot modify yourself' }, { status: 400 });
        }

        let updateData: Record<string, unknown> = {};
        let message = '';

        switch (action) {
            case 'addCredits': {
                const parsed = parseCreditsAmount(value);
                if (!parsed.ok) {
                    return NextResponse.json({ error: parsed.error }, { status: 400 });
                }

                const creditsToAdd = parsed.value;
                const deltaCheck = canApplyCreditDelta(targetUser.credits, creditsToAdd);
                if (!deltaCheck.ok) {
                    return NextResponse.json(
                        { error: 'Credits cannot go below zero', current: targetUser.credits, requested: creditsToAdd },
                        { status: 400 }
                    );
                }

                updateData = { credits: { increment: creditsToAdd } };
                message = creditsToAdd >= 0
                    ? `Added ${creditsToAdd} credits`
                    : `Removed ${Math.abs(creditsToAdd)} credits`;
                break;
            }

            case 'setCredits': {
                const parsed = parseCreditsAmount(value);
                if (!parsed.ok) {
                    return NextResponse.json({ error: parsed.error }, { status: 400 });
                }

                const newCredits = parsed.value;
                if (newCredits < 0) {
                    return NextResponse.json({ error: 'Credits must be zero or greater' }, { status: 400 });
                }

                updateData = { credits: newCredits };
                message = `Set credits to ${newCredits}`;
                break;
            }

            case 'setPlan':
                if (!['FREE', 'PRO', 'PRO_PLUS'].includes(String(value))) {
                    return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
                }
                updateData = { plan: value };
                message = `Changed plan to ${value}`;
                break;

            case 'toggleAdmin':
                updateData = { isAdmin: !targetUser.isAdmin };
                message = targetUser.isAdmin ? 'Removed admin status' : 'Granted admin status';
                break;

            case 'ban':
                await blockEntity('USER', targetUser.id, String(value) || 'Banned by admin');
                await prisma.blockedEntity.deleteMany({
                    where: {
                        type: 'USER',
                        value: targetUser.email,
                    },
                });
                message = 'User banned';
                break;

            case 'unban':
                // Remove blocked entity
                await prisma.blockedEntity.deleteMany({
                    where: {
                        type: 'USER',
                        value: { in: [targetUser.id, targetUser.email] },
                    },
                });
                message = 'User unbanned';
                break;

            default:
                return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

        // Update user if there's data to update
        let updatedUser = targetUser;
        if (Object.keys(updateData).length > 0) {
            updatedUser = await prisma.user.update({
                where: { id: userId },
                data: updateData,
                select: { id: true, email: true, credits: true, plan: true, isAdmin: true },
            });
        }

        logger.info(`Admin ${adminId} performed ${action} on user ${userId}: ${message}`);

        return NextResponse.json({
            success: true,
            message,
            user: updatedUser,
        });

    } catch (error) {
        logger.error('Admin users patch error', error);
        return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }
}
