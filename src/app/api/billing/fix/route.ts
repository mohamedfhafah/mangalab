import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { getSubscriptionPeriodEnd, selectPreferredSubscription, stripe } from '@/lib/billing/stripe';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('billing-fix');

/**
 * Sync Subscription Data from Stripe
 * 
 * This endpoint syncs subscription data FROM Stripe to fix any discrepancies.
 * - billingPeriod is DETECTED from Stripe subscription interval
 * - subscriptionStatus is SYNCED from Stripe
 * - User CANNOT set their own billing period (prevents abuse)
 * 
 * Use this when:
 * - billingPeriod is null but user has active subscription
 * - subscriptionStatus is NONE but user has a paid plan
 * - Webhooks didn't fire properly during initial subscription
 */
export async function POST() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        // Get current user
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                plan: true,
                subscriptionStatus: true,
                billingPeriod: true,
                credits: true,
                stripeCustomerId: true,
                stripeSubscriptionId: true,
            },
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        // User must have a Stripe customer ID to sync
        if (!user.stripeCustomerId) {
            return NextResponse.json({
                error: 'No Stripe customer found. Please contact support.',
                hint: 'You may need to subscribe through the pricing page first.'
            }, { status: 400 });
        }

        // Fetch active subscription from Stripe
        let stripeSubscription = null;
        let detectedBillingPeriod: 'MONTHLY' | 'YEARLY' | null = null;
        let stripeStatus: string | null = null;

        try {
            const subscriptions = await stripe.subscriptions.list({
                customer: user.stripeCustomerId,
                status: 'all', // Get all to check status
                limit: 10,
            });

            stripeSubscription = selectPreferredSubscription(subscriptions.data);

            if (stripeSubscription) {
                stripeStatus = stripeSubscription.status;

                // Detect billing period from Stripe subscription interval
                const interval = stripeSubscription.items.data[0]?.price?.recurring?.interval;
                detectedBillingPeriod = interval === 'year' ? 'YEARLY' : 'MONTHLY';
            }
        } catch (e) {
            logger.error('Failed to fetch Stripe subscription', e);
            return NextResponse.json({
                error: 'Failed to connect to Stripe. Please try again.'
            }, { status: 500 });
        }

        if (!stripeSubscription) {
            return NextResponse.json({
                error: 'No subscription found in Stripe.',
                current: { plan: user.plan, status: user.subscriptionStatus },
                hint: 'Your subscription may have expired or been canceled.'
            }, { status: 404 });
        }

        // Build update data ONLY from Stripe data
        const updateData: Record<string, unknown> = {};

        // Sync subscription status from Stripe
        const statusMap: Record<string, string> = {
            'active': 'ACTIVE',
            'past_due': 'PAST_DUE',
            'canceled': 'CANCELED',
            'trialing': 'TRIALING',
        };
        const newStatus = statusMap[stripeStatus || ''] || 'NONE';

        if (user.subscriptionStatus !== newStatus) {
            updateData.subscriptionStatus = newStatus;
        }

        // Sync billing period from Stripe (detected from interval)
        if (detectedBillingPeriod && user.billingPeriod !== detectedBillingPeriod) {
            updateData.billingPeriod = detectedBillingPeriod;
        }

        // Sync subscription ID
        if (stripeSubscription.id && user.stripeSubscriptionId !== stripeSubscription.id) {
            updateData.stripeSubscriptionId = stripeSubscription.id;
        }

        // Sync period end
        const periodEnd = getSubscriptionPeriodEnd(stripeSubscription);
        if (periodEnd) {
            updateData.subscriptionPeriodEnd = new Date(periodEnd * 1000);
        }

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json({
                success: true,
                message: 'Data is already in sync with Stripe',
                current: {
                    plan: user.plan,
                    status: user.subscriptionStatus,
                    billingPeriod: user.billingPeriod,
                },
            });
        }

        const updated = await prisma.user.update({
            where: { id: userId },
            data: updateData,
            select: {
                plan: true,
                subscriptionStatus: true,
                billingPeriod: true,
                subscriptionPeriodEnd: true,
            },
        });

        logger.info(`User ${userId} synced from Stripe`, updateData);

        return NextResponse.json({
            success: true,
            message: 'Subscription data synced from Stripe',
            syncedFields: Object.keys(updateData),
            before: {
                status: user.subscriptionStatus,
                billingPeriod: user.billingPeriod,
            },
            after: {
                status: updated.subscriptionStatus,
                billingPeriod: updated.billingPeriod,
                periodEnd: updated.subscriptionPeriodEnd?.toISOString(),
            },
        });

    } catch (error) {
        logger.error('Sync subscription error', error);
        return NextResponse.json({ error: 'Failed to sync subscription' }, { status: 500 });
    }
}
