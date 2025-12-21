import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { stripe } from '@/lib/stripe';
import { prisma } from '@/lib/prisma';
import Stripe from 'stripe';
import { notifyCreditsAdded } from '@/lib/notifications';
import { NotificationType, NotificationPriority, SubscriptionStatus, BillingPeriod } from '@prisma/client';

export async function POST(req: NextRequest) {
    console.log('🔔 [WEBHOOK] Received Stripe Webhook request');
    const body = await req.text();
    const signature = (await headers()).get('stripe-signature') as string;

    let event: Stripe.Event;

    try {
        if (!process.env.STRIPE_WEBHOOK_SECRET) {
            console.error('⚠️ STRIPE_WEBHOOK_SECRET is missing');
            return NextResponse.json({ error: 'Webhook secret missing' }, { status: 500 });
        }

        event = stripe.webhooks.constructEvent(
            body,
            signature,
            process.env.STRIPE_WEBHOOK_SECRET
        );
    } catch (error) {
        console.error(`Webhook signature verification failed: ${(error as Error).message}`);
        return NextResponse.json({ error: 'Webhook Error' }, { status: 400 });
    }

    console.log(`🔍 Processing event: ${event.type}`);

    try {
        switch (event.type) {
            // ============ CHECKOUT ============
            case 'checkout.session.completed':
                console.log('✅ checkout.session.completed');
                await handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
                break;

            // ============ SUBSCRIPTIONS ============
            case 'customer.subscription.created':
                console.log('✅ customer.subscription.created');
                await handleSubscriptionCreated(event.data.object as Stripe.Subscription);
                break;

            case 'customer.subscription.updated':
                console.log('✅ customer.subscription.updated');
                await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
                break;

            case 'customer.subscription.deleted':
                console.log('✅ customer.subscription.deleted');
                await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
                break;

            // ============ INVOICES ============
            case 'invoice.paid':
                console.log('✅ invoice.paid');
                await handleInvoicePaid(event.data.object as Stripe.Invoice);
                break;

            case 'invoice.payment_failed':
                console.log('⚠️ invoice.payment_failed');
                await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice);
                break;

            default:
                console.log(`Unhandled event type: ${event.type}`);
        }
    } catch (error) {
        console.error('Error handling webhook event:', error);
        return NextResponse.json({ error: 'Handler Error' }, { status: 500 });
    }

    return NextResponse.json({ received: true });
}

// ============ CHECKOUT HANDLER ============

async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
    const userId = session.metadata?.userId;
    const creditsStr = session.metadata?.credits;
    const planId = session.metadata?.plan;
    const type = session.metadata?.type;
    const billingPeriodStr = session.metadata?.billingPeriod;

    if (!userId || !creditsStr) {
        console.error('Missing metadata in checkout session:', session.id);
        return;
    }

    const creditsToAdd = parseInt(creditsStr, 10);
    if (isNaN(creditsToAdd)) {
        console.error('Invalid credits value:', creditsStr);
        return;
    }

    console.log(`💰 Fulfilling order for User ${userId}: +${creditsToAdd} credits (${type})`);

    // Determine billing period
    const billingPeriod: BillingPeriod | null = billingPeriodStr === 'yearly' ? 'YEARLY' : billingPeriodStr === 'monthly' ? 'MONTHLY' : null;

    // Update user
    const updateData: Record<string, unknown> = {
        credits: { increment: creditsToAdd },
    };

    // Update customer ID
    if (session.customer) {
        updateData.stripeCustomerId = session.customer as string;
    }

    // For subscriptions, update plan and subscription status
    if (type === 'SUBSCRIPTION' && planId) {
        updateData.plan = planId === 'pro' ? 'PRO' : planId === 'pro_plus' ? 'PRO_PLUS' : 'FREE';
        updateData.subscriptionStatus = 'ACTIVE';
        if (billingPeriod) {
            updateData.billingPeriod = billingPeriod;
        }
        // Subscription ID will be set by the subscription.created webhook
    }

    const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: updateData,
    });

    // Send notification
    try {
        await notifyCreditsAdded(userId, creditsToAdd);

        if (type === 'SUBSCRIPTION') {
            await prisma.notification.create({
                data: {
                    userId,
                    type: NotificationType.ANNOUNCEMENT,
                    title: 'Plan Upgraded! 🚀',
                    message: `Welcome to the ${planId?.toUpperCase()} plan! Your ${creditsToAdd} credits have been added.`,
                    priority: NotificationPriority.HIGH,
                }
            });
        }
    } catch (e) {
        console.error('Failed to send notification:', e);
    }

    console.log(`✅ Fulfillment complete. New balance: ${updatedUser.credits}`);
}

// ============ SUBSCRIPTION HANDLERS ============

async function handleSubscriptionCreated(subscription: Stripe.Subscription) {
    const customerId = subscription.customer as string;

    // Find user by Stripe customer ID
    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        console.error(`User not found for customer: ${customerId}`);
        return;
    }

    // Update subscription details
    await prisma.user.update({
        where: { id: user.id },
        data: {
            stripeSubscriptionId: subscription.id,
            subscriptionStatus: mapSubscriptionStatus(subscription.status),
            subscriptionPeriodEnd: new Date(subscription.current_period_end * 1000),
        },
    });

    console.log(`✅ Subscription created for user ${user.id}: ${subscription.id}`);
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
    const customerId = subscription.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        console.error(`User not found for customer: ${customerId}`);
        return;
    }

    // Update subscription status and period end
    await prisma.user.update({
        where: { id: user.id },
        data: {
            subscriptionStatus: mapSubscriptionStatus(subscription.status),
            subscriptionPeriodEnd: new Date(subscription.current_period_end * 1000),
        },
    });

    console.log(`✅ Subscription updated for user ${user.id}: status=${subscription.status}`);
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
    const customerId = subscription.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        console.error(`User not found for customer: ${customerId}`);
        return;
    }

    // Downgrade to FREE plan
    await prisma.user.update({
        where: { id: user.id },
        data: {
            plan: 'FREE',
            subscriptionStatus: 'CANCELED',
            stripeSubscriptionId: null,
            subscriptionPeriodEnd: null,
            billingPeriod: null,
        },
    });

    // Notify user
    await prisma.notification.create({
        data: {
            userId: user.id,
            type: NotificationType.ANNOUNCEMENT,
            title: 'Subscription Canceled',
            message: 'Your subscription has been canceled. You\'ve been moved to the Free plan. Any remaining credits are still available!',
            priority: NotificationPriority.HIGH,
        }
    });

    console.log(`✅ Subscription canceled for user ${user.id}. Downgraded to FREE.`);
}

// ============ INVOICE HANDLERS ============

async function handleInvoicePaid(invoice: Stripe.Invoice) {
    // Only handle subscription renewals, not the first invoice
    if (!invoice.subscription || invoice.billing_reason !== 'subscription_cycle') {
        console.log('Skipping invoice.paid - not a renewal');
        return;
    }

    const customerId = invoice.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        console.error(`User not found for customer: ${customerId}`);
        return;
    }

    // Get the subscription to find the plan
    const subscription = await stripe.subscriptions.retrieve(invoice.subscription as string);

    // Determine credits based on plan
    let creditsToAdd = 0;
    if (user.plan === 'PRO') {
        creditsToAdd = 55;
    } else if (user.plan === 'PRO_PLUS') {
        creditsToAdd = 150;
    }

    if (creditsToAdd === 0) {
        console.log('No credits to add for this plan');
        return;
    }

    // Add monthly credits
    const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
            credits: { increment: creditsToAdd },
            subscriptionPeriodEnd: new Date(subscription.current_period_end * 1000),
            subscriptionStatus: 'ACTIVE',
        },
    });

    // Notify user
    await notifyCreditsAdded(user.id, creditsToAdd);

    await prisma.notification.create({
        data: {
            userId: user.id,
            type: NotificationType.ANNOUNCEMENT,
            title: 'Monthly Credits Renewed! 🎉',
            message: `Your ${creditsToAdd} monthly credits have been added. New balance: ${updatedUser.credits} credits.`,
            priority: NotificationPriority.MEDIUM,
        }
    });

    console.log(`✅ Monthly renewal for user ${user.id}: +${creditsToAdd} credits. New balance: ${updatedUser.credits}`);
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
    const customerId = invoice.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        console.error(`User not found for customer: ${customerId}`);
        return;
    }

    // Update status to past_due
    await prisma.user.update({
        where: { id: user.id },
        data: {
            subscriptionStatus: 'PAST_DUE',
        },
    });

    // Notify user
    await prisma.notification.create({
        data: {
            userId: user.id,
            type: NotificationType.ANNOUNCEMENT,
            title: '⚠️ Payment Failed',
            message: 'We couldn\'t process your subscription payment. Please update your payment method to avoid service interruption.',
            priority: NotificationPriority.CRITICAL,
        }
    });

    console.log(`⚠️ Payment failed for user ${user.id}. Status set to PAST_DUE.`);
}

// ============ HELPERS ============

function mapSubscriptionStatus(stripeStatus: string): SubscriptionStatus {
    switch (stripeStatus) {
        case 'active':
            return 'ACTIVE';
        case 'past_due':
            return 'PAST_DUE';
        case 'canceled':
            return 'CANCELED';
        case 'trialing':
            return 'TRIALING';
        default:
            return 'NONE';
    }
}
