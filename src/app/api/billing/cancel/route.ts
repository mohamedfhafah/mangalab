import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { stripe } from '@/lib/stripe';
import { prisma } from '@/lib/prisma';

/**
 * Cancel user's subscription
 * This will cancel at the end of the current billing period (not immediately)
 */
export async function POST() {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Get user with subscription info
        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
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
            where: { id: session.user.id },
            data: {
                subscriptionStatus: 'CANCELED',
            },
        });

        return NextResponse.json({
            success: true,
            cancelAt: new Date(subscription.current_period_end * 1000).toISOString(),
            message: 'Subscription will be canceled at the end of the billing period',
        });

    } catch (error) {
        console.error('[CANCEL_SUBSCRIPTION_ERROR]', error);
        return NextResponse.json({ error: 'Failed to cancel subscription' }, { status: 500 });
    }
}
