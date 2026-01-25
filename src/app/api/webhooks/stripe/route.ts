import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { getInvoiceSubscriptionId, getSubscriptionPeriodEnd, stripe } from '@/lib/billing/stripe';
import { beginStripeEventProcessing, markStripeEventFailed, markStripeEventProcessed } from '@/lib/billing/stripe-events';
import { prisma } from '@/lib/db/prisma';
import Stripe from 'stripe';
import { notifyCreditsAdded } from '@/lib/comms/notifications';
import { NotificationType, NotificationPriority, SubscriptionStatus, BillingPeriod } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { parsePositiveCreditsAmount } from '@/lib/billing/credit-guards';

const logger = createLogger('stripe-webhook');

export async function POST(req: NextRequest) {
    logger.info('Received Stripe Webhook request');
    const body = await req.text();
    const signature = (await headers()).get('stripe-signature') as string;

    let event: Stripe.Event;

    try {
        if (!process.env.STRIPE_WEBHOOK_SECRET) {
            logger.error('STRIPE_WEBHOOK_SECRET is missing');
            return NextResponse.json({ error: 'Webhook secret missing' }, { status: 500 });
        }

        event = stripe.webhooks.constructEvent(
            body,
            signature,
            process.env.STRIPE_WEBHOOK_SECRET
        );
    } catch (error) {
        logger.error('Webhook signature verification failed', (error as Error).message);
        return NextResponse.json({ error: 'Webhook Error' }, { status: 400 });
    }

    logger.info(`Processing event: ${event.type}`);

    const processingGuard = await beginStripeEventProcessing(event.id, event.type);
    if (!processingGuard.shouldProcess) {
        logger.info(`Skipping duplicate Stripe event ${event.id}`, processingGuard.reason);
        return NextResponse.json({ received: true, duplicate: true, reason: processingGuard.reason });
    }

    try {
        switch (event.type) {
            // ============ CHECKOUT ============
            case 'checkout.session.completed':
                logger.info('checkout.session.completed');
                await handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
                break;

            // ============ SUBSCRIPTIONS ============
            case 'customer.subscription.created':
                logger.info('customer.subscription.created');
                await handleSubscriptionCreated(event.data.object as Stripe.Subscription);
                break;

            case 'customer.subscription.updated':
                logger.info('customer.subscription.updated');
                await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
                break;

            case 'customer.subscription.deleted':
                logger.info('customer.subscription.deleted');
                await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
                break;

            // ============ INVOICES ============
            case 'invoice.paid':
                logger.info('invoice.paid');
                await handleInvoicePaid(event.data.object as Stripe.Invoice);
                break;

            case 'invoice.payment_failed':
                logger.warn('invoice.payment_failed');
                await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice);
                break;

            default:
                logger.debug(`Unhandled event type: ${event.type}`);
        }
        await markStripeEventProcessed(event.id);
    } catch (error) {
        logger.error('Error handling webhook event', error);
        await markStripeEventFailed(event.id, error);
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
        logger.warn('Missing metadata in checkout session', session.id);
        return;
    }

    const creditsParsed = parsePositiveCreditsAmount(creditsStr);
    if (!creditsParsed.ok) {
        logger.warn('Invalid credits value', creditsParsed.error);
        return;
    }
    const creditsToAdd = creditsParsed.value;

    const paymentType = type || 'CREDIT_PACK';

    logger.info(`Fulfilling order for user ${userId}: +${creditsToAdd} credits (${paymentType})`);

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
    if (paymentType === 'SUBSCRIPTION' && planId) {
        updateData.plan = planId === 'pro' ? 'PRO' : planId === 'pro_plus' ? 'PRO_PLUS' : 'FREE';
        updateData.subscriptionStatus = 'ACTIVE';
        if (billingPeriod) {
            updateData.billingPeriod = billingPeriod;
        }
        // Subscription ID will be set by the subscription.created webhook
    }
    const result = await prisma.$transaction(async (tx) => {
        const alreadyProcessed = await tx.processedPayment.findUnique({
            where: { stripeSessionId: session.id },
        });

        if (alreadyProcessed) {
            return { alreadyProcessed: true, updatedUser: null, payment: alreadyProcessed };
        }

        const payment = await tx.processedPayment.create({
            data: {
                stripeSessionId: session.id,
                creditsAdded: creditsToAdd,
                type: paymentType,
                user: { connect: { id: userId } },
            },
        });

        const updatedUser = await tx.user.update({
            where: { id: userId },
            data: updateData,
        });

        return { alreadyProcessed: false, updatedUser, payment };
    });

    if (result.alreadyProcessed) {
        logger.info(`Checkout session already processed: ${session.id}`);
        return;
    }

    // Send notification
    try {
        await notifyCreditsAdded(userId, creditsToAdd);

        if (paymentType === 'SUBSCRIPTION') {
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
        logger.warn('Failed to send notification', e);
    }

    logger.info(`Fulfillment complete. New balance: ${result.updatedUser?.credits}`);
}

// ============ SUBSCRIPTION HANDLERS ============

async function handleSubscriptionCreated(subscription: Stripe.Subscription) {
    const customerId = subscription.customer as string;

    // Find user by Stripe customer ID
    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        logger.warn(`User not found for customer: ${customerId}`);
        return;
    }

    // Update subscription details
    const periodEnd = getSubscriptionPeriodEnd(subscription);

    await prisma.user.update({
        where: { id: user.id },
        data: {
            stripeSubscriptionId: subscription.id,
            subscriptionStatus: mapSubscriptionStatus(subscription.status),
            subscriptionPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : undefined,
        },
    });

    logger.info(`Subscription created for user ${user.id}: ${subscription.id}`);
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
    const customerId = subscription.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        logger.warn(`User not found for customer: ${customerId}`);
        return;
    }

    // Update subscription status and period end
    const periodEnd = getSubscriptionPeriodEnd(subscription);

    await prisma.user.update({
        where: { id: user.id },
        data: {
            subscriptionStatus: mapSubscriptionStatus(subscription.status),
            subscriptionPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : undefined,
        },
    });

    logger.info(`Subscription updated for user ${user.id}: status=${subscription.status}`);
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
    const customerId = subscription.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        logger.warn(`User not found for customer: ${customerId}`);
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

    logger.info(`Subscription canceled for user ${user.id}. Downgraded to FREE.`);
}

// ============ INVOICE HANDLERS ============

async function handleInvoicePaid(invoice: Stripe.Invoice) {
    const subscriptionId = getInvoiceSubscriptionId(invoice);
    // Only handle subscription renewals, not the first invoice
    if (!subscriptionId || invoice.billing_reason !== 'subscription_cycle') {
        logger.debug('Skipping invoice.paid - not a renewal');
        return;
    }

    const customerId = invoice.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        logger.warn(`User not found for customer: ${customerId}`);
        return;
    }

    // Get the subscription to find the plan
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);

    // Determine credits based on plan
    let creditsToAdd = 0;
    if (user.plan === 'PRO') {
        creditsToAdd = 55;
    } else if (user.plan === 'PRO_PLUS') {
        creditsToAdd = 150;
    }

    if (creditsToAdd === 0) {
        logger.debug('No credits to add for this plan');
        return;
    }

    const periodEnd = getSubscriptionPeriodEnd(subscription);
    const result = await prisma.$transaction(async (tx) => {
        const alreadyProcessed = await tx.processedPayment.findUnique({
            where: { stripeSessionId: invoice.id },
        });

        if (alreadyProcessed) {
            return { alreadyProcessed: true, updatedUser: null, payment: alreadyProcessed };
        }

        const payment = await tx.processedPayment.create({
            data: {
                stripeSessionId: invoice.id,
                creditsAdded: creditsToAdd,
                type: 'SUBSCRIPTION_RENEWAL',
                user: { connect: { id: user.id } },
            },
        });

        const updatedUser = await tx.user.update({
            where: { id: user.id },
            data: {
                credits: { increment: creditsToAdd },
                subscriptionPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : undefined,
                subscriptionStatus: 'ACTIVE',
            },
        });

        return { alreadyProcessed: false, updatedUser, payment };
    });

    if (result.alreadyProcessed) {
        logger.info(`Invoice already processed: ${invoice.id}`);
        return;
    }

    // Notify user
    await notifyCreditsAdded(user.id, creditsToAdd);

    await prisma.notification.create({
        data: {
            userId: user.id,
            type: NotificationType.ANNOUNCEMENT,
            title: 'Monthly Credits Renewed! 🎉',
            message: `Your ${creditsToAdd} monthly credits have been added. New balance: ${result.updatedUser?.credits} credits.`,
            priority: NotificationPriority.MEDIUM,
        }
    });

    logger.info(`Monthly renewal for user ${user.id}: +${creditsToAdd} credits. New balance: ${result.updatedUser?.credits}`);
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
    const customerId = invoice.customer as string;

    const user = await prisma.user.findUnique({
        where: { stripeCustomerId: customerId },
    });

    if (!user) {
        logger.warn(`User not found for customer: ${customerId}`);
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

    logger.warn(`Payment failed for user ${user.id}. Status set to PAST_DUE.`);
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
