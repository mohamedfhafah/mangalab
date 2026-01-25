import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getSubscriptionPeriodEnd, stripe } from '@/lib/billing/stripe';
import { SUBSCRIPTION_TIERS, getTierPrice, BillingPeriod } from '@/lib/billing/pricing';
import { createLogger } from '@/lib/utils/logger';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('billing-switch');

/**
 * Switch Subscription Billing Period (Monthly ↔ Yearly)
 * 
 * This endpoint allows users to switch their subscription billing period
 * (e.g., from monthly to yearly for a discount).
 * 
 * Stripe handles proration automatically:
 * - Switching to yearly: User pays the prorated difference
 * - Switching to monthly: Credit is applied to future invoices
 */
export async function POST(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const body = await req.json();
        const { targetPeriod } = body as { targetPeriod: BillingPeriod };

        if (!targetPeriod || !['monthly', 'yearly'].includes(targetPeriod)) {
            return NextResponse.json({ error: 'Invalid billing period' }, { status: 400 });
        }

        // Get user with subscription info
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                stripeSubscriptionId: true,
                stripeCustomerId: true,
                plan: true,
                billingPeriod: true,
            },
        });

        if (!user?.stripeSubscriptionId) {
            return NextResponse.json({
                error: 'No active subscription found. Please subscribe first.'
            }, { status: 400 });
        }

        if (user.billingPeriod?.toLowerCase() === targetPeriod) {
            return NextResponse.json({
                error: `You're already on ${targetPeriod} billing`
            }, { status: 400 });
        }

        // Get current subscription from Stripe
        const subscription = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);

        if (subscription.status !== 'active') {
            return NextResponse.json({
                error: 'Subscription is not active. Cannot switch billing period.'
            }, { status: 400 });
        }

        // Find the plan tier
        const tier = Object.values(SUBSCRIPTION_TIERS).find(t => t.id === user.plan?.toLowerCase());
        if (!tier) {
            return NextResponse.json({ error: 'Invalid plan configuration' }, { status: 500 });
        }

        // Calculate new price
        const newPrice = getTierPrice(tier, targetPeriod);
        const newInterval = targetPeriod === 'yearly' ? 'year' : 'month';

        // Update the subscription with new price
        // Stripe will prorate automatically
        const updatedSubscription = await stripe.subscriptions.update(user.stripeSubscriptionId, {
            items: [{
                id: subscription.items.data[0].id,
                price_data: {
                    currency: 'usd',
                    product: subscription.items.data[0].price.product as string,
                    unit_amount: Math.round(newPrice * 100),
                    recurring: {
                        interval: newInterval,
                    },
                },
            }],
            proration_behavior: 'create_prorations', // Automatically handle proration
        });

        // Get the period end from the subscription
        const periodEnd = getSubscriptionPeriodEnd(updatedSubscription);
        if (!periodEnd) {
            return NextResponse.json({
                error: 'Unable to determine billing period end'
            }, { status: 500 });
        }

        // Update user's billing period in database
        await prisma.user.update({
            where: { id: userId },
            data: {
                billingPeriod: targetPeriod.toUpperCase() as 'MONTHLY' | 'YEARLY',
                subscriptionPeriodEnd: new Date(periodEnd * 1000),
            },
        });

        // Calculate savings for yearly (if applicable)
        const savings = targetPeriod === 'yearly'
            ? tier.monthlyPrice * 12 - tier.yearlyPrice
            : 0;

        logger.info(`User ${userId} switched to ${targetPeriod} billing`);

        return NextResponse.json({
            success: true,
            newPeriod: targetPeriod,
            newPrice: newPrice,
            nextBillingDate: new Date(periodEnd * 1000).toISOString(),
            savings: savings,
            message: targetPeriod === 'yearly'
                ? `Switched to yearly billing! You'll save $${savings.toFixed(2)}/year.`
                : 'Switched to monthly billing.',
        });

    } catch (error) {
        logger.error('Switch billing error', error);
        return NextResponse.json({
            error: error instanceof Error ? error.message : 'Failed to switch billing period'
        }, { status: 500 });
    }
}
