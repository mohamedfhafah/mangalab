import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { getSubscriptionPeriodEnd, stripe } from '@/lib/billing/stripe';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('billing-cancel');

/**
 * Cancel user's subscription
 * This will cancel at the end of the current billing period (not immediately)
 */
export async function POST() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        // Get user with subscription info
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                stripeSubscriptionId: true,
                stripeCustomerId: true,
            },
        });

        if (!user?.stripeSubscriptionId) {
            return NextResponse.json({
                error: 'No active subscription found'
            }, { status: 400 });
        }

        // Cancel subscription at period end (user keeps access until period ends)
        const subscription = await stripe.subscriptions.update(user.stripeSubscriptionId, {
            cancel_at_period_end: true,
        });

        // Update local status
        await prisma.user.update({
            where: { id: userId },
            data: {
                subscriptionStatus: 'CANCELED',
            },
        });

        const periodEnd = getSubscriptionPeriodEnd(subscription);
        if (!periodEnd) {
            return NextResponse.json({
                error: 'Unable to determine billing period end'
            }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            cancelAt: new Date(periodEnd * 1000).toISOString(),
            message: 'Subscription will be canceled at the end of the billing period',
        });

    } catch (error) {
        logger.error('Cancel subscription error', error);
        return NextResponse.json({ error: 'Failed to cancel subscription' }, { status: 500 });
    }
}
