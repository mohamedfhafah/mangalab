import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { getSubscriptionPeriodEnd, selectPreferredSubscription, stripe } from '@/lib/billing/stripe';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('admin-fix-user');

/**
 * Admin-Only: Fix User Subscription Data
 * 
 * This endpoint allows admins to manually fix subscription data for users
 * whose webhooks failed or who subscribed before proper tracking was in place.
 * 
 * SECURITY: Only accessible by admin users
 */
export async function POST(req: NextRequest) {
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
        const { userId, email, stripeCustomerId, billingPeriod, subscriptionStatus } = body as {
            userId?: string;
            email?: string;
            stripeCustomerId?: string;
            billingPeriod?: 'MONTHLY' | 'YEARLY';
            subscriptionStatus?: 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'TRIALING' | 'NONE';
        };

        if (!userId && !email) {
            return NextResponse.json({ error: 'userId or email required' }, { status: 400 });
        }

        // Find the user
        const targetUser = await prisma.user.findFirst({
            where: userId ? { id: userId } : { email },
            select: {
                id: true,
                email: true,
                plan: true,
                subscriptionStatus: true,
                billingPeriod: true,
                stripeCustomerId: true,
            },
        });

        if (!targetUser) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        // Build update data
        const updateData: Record<string, unknown> = {};

        if (stripeCustomerId) {
            updateData.stripeCustomerId = stripeCustomerId;
        }

        if (billingPeriod) {
            updateData.billingPeriod = billingPeriod;
        }

        if (subscriptionStatus) {
            updateData.subscriptionStatus = subscriptionStatus;
        }

        // If stripeCustomerId provided, try to sync from Stripe
        if (stripeCustomerId) {
            try {
                const subscriptions = await stripe.subscriptions.list({
                    customer: stripeCustomerId,
                    status: 'all',
                    limit: 10,
                });

                const sub = selectPreferredSubscription(subscriptions.data);

                if (sub) {
                    const interval = sub.items.data[0]?.price?.recurring?.interval;

                    if (!billingPeriod) {
                        updateData.billingPeriod = interval === 'year' ? 'YEARLY' : 'MONTHLY';
                    }

                    updateData.stripeSubscriptionId = sub.id;

                    const periodEnd = getSubscriptionPeriodEnd(sub);
                    if (periodEnd) {
                        updateData.subscriptionPeriodEnd = new Date(periodEnd * 1000);
                    }

                    const statusMap: Record<string, string> = {
                        'active': 'ACTIVE',
                        'past_due': 'PAST_DUE',
                        'canceled': 'CANCELED',
                        'trialing': 'TRIALING',
                    };
                    if (!subscriptionStatus) {
                        updateData.subscriptionStatus = statusMap[sub.status] || 'NONE';
                    }
                }
            } catch (e) {
                logger.warn('Failed to fetch from Stripe', e);
            }
        }

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json({
                error: 'No updates provided',
                hint: 'Provide stripeCustomerId, billingPeriod, or subscriptionStatus'
            }, { status: 400 });
        }

        const updated = await prisma.user.update({
            where: { id: targetUser.id },
            data: updateData,
            select: {
                email: true,
                plan: true,
                subscriptionStatus: true,
                billingPeriod: true,
                stripeCustomerId: true,
                stripeSubscriptionId: true,
            },
        });

        logger.info(`Admin ${adminId} fixed user ${targetUser.id}`, updateData);

        return NextResponse.json({
            success: true,
            message: 'User subscription data fixed',
            before: {
                email: targetUser.email,
                plan: targetUser.plan,
                status: targetUser.subscriptionStatus,
                billingPeriod: targetUser.billingPeriod,
            },
            after: updated,
        });

    } catch (error) {
        logger.error('Admin fix user error', error);
        return NextResponse.json({ error: 'Failed to fix subscription' }, { status: 500 });
    }
}
