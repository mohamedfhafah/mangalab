import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/billing/stripe';
import { prisma } from '@/lib/db/prisma';
import { notifyCreditsAdded } from '@/lib/comms/notifications';
import { NotificationType, NotificationPriority } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { parsePositiveCreditsAmount } from '@/lib/billing/credit-guards';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('verify-payment');

/**
 * Fallback Payment Verification API
 * 
 * This endpoint is called when a user returns to the dashboard after completing
 * a Stripe checkout. It verifies the payment status directly with Stripe and
 * fulfills the order if the webhook hasn't already processed it.
 * 
 * IDEMPOTENCY: Uses ProcessedPayment table to prevent double-crediting.
 */
export async function GET(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { session, userId: currentUserId } = authResult;

        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');

        if (!sessionId) {
            return NextResponse.json({ error: 'Missing session_id' }, { status: 400 });
        }

        logger.info(`Checking payment for session: ${sessionId}`);

        // ========== IDEMPOTENCY CHECK ==========
        // Check if this session was already processed
        const existingPayment = await prisma.processedPayment.findUnique({
            where: { stripeSessionId: sessionId }
        });

        if (existingPayment) {
            logger.info(`Session already processed: ${sessionId}`);
            return NextResponse.json({
                fulfilled: true,
                alreadyProcessed: true,
                creditsAdded: existingPayment.creditsAdded,
                processedAt: existingPayment.processedAt
            });
        }

        // ========== STRIPE VERIFICATION ==========
        // Fetch the Checkout Session from Stripe
        const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);

        // Verify payment status
        if (checkoutSession.payment_status !== 'paid') {
            logger.warn(`Session not paid: ${checkoutSession.payment_status}`);
            return NextResponse.json({
                fulfilled: false,
                reason: 'Payment not completed',
                status: checkoutSession.payment_status
            });
        }

        // Extract metadata
        const userId = checkoutSession.metadata?.userId;
        const creditsStr = checkoutSession.metadata?.credits;
        const planId = checkoutSession.metadata?.plan;
        const type = checkoutSession.metadata?.type || 'CREDIT_PACK';

        // Security: Ensure the session belongs to the logged-in user
        if (userId !== currentUserId) {
            logger.warn(`User mismatch: ${userId} vs ${currentUserId}`);
            return NextResponse.json({ error: 'Session does not belong to user' }, { status: 403 });
        }

        if (!creditsStr) {
            return NextResponse.json({ error: 'Invalid session metadata' }, { status: 400 });
        }

        const creditsParsed = parsePositiveCreditsAmount(creditsStr);
        if (!creditsParsed.ok) {
            return NextResponse.json({ error: creditsParsed.error }, { status: 400 });
        }

        const creditsToAdd = creditsParsed.value;

        // ========== ATOMIC FULFILLMENT WITH IDEMPOTENCY ==========
        // Use a transaction to ensure atomicity: record payment + add credits
        try {
            const result = await prisma.$transaction(async (tx) => {
                // Double-check inside transaction (race condition protection)
                const alreadyProcessed = await tx.processedPayment.findUnique({
                    where: { stripeSessionId: sessionId }
                });

                if (alreadyProcessed) {
                    return { alreadyProcessed: true, payment: alreadyProcessed };
                }

                // Record the payment (this creates the idempotency key)
                const payment = await tx.processedPayment.create({
                    data: {
                        stripeSessionId: sessionId,
                        creditsAdded: creditsToAdd,
                        type,
                        user: { connect: { id: userId } },
                    }
                });

                // Add credits to user
                const updatedUser = await tx.user.update({
                    where: { id: userId },
                    data: {
                        credits: { increment: creditsToAdd },
                        ...(type === 'SUBSCRIPTION' && planId ? {
                            plan: planId === 'pro' ? 'PRO' : planId === 'pro_plus' ? 'PRO_PLUS' : 'FREE'
                        } : {}),
                        ...(checkoutSession.customer ? { stripeCustomerId: checkoutSession.customer as string } : {}),
                    },
                });

                return { alreadyProcessed: false, payment, updatedUser };
            });

            if (result.alreadyProcessed) {
                logger.info(`Session already processed (race): ${sessionId}`);
                return NextResponse.json({
                    fulfilled: true,
                    alreadyProcessed: true,
                    creditsAdded: result.payment.creditsAdded
                });
            }

            logger.info(`Fulfilled payment: +${creditsToAdd} credits for user ${userId}`);

            // Send notification (non-blocking)
            notifyCreditsAdded(userId, creditsToAdd).catch(e =>
                logger.warn('Failed to send notification', e)
            );

            if (type === 'SUBSCRIPTION') {
                prisma.notification.create({
                    data: {
                        userId,
                        type: NotificationType.ANNOUNCEMENT,
                        title: 'Plan Upgraded! 🚀',
                        message: `You are now on the ${planId} plan. Enjoy your new features!`,
                        priority: NotificationPriority.HIGH,
                    }
                }).catch(e => logger.warn('Failed to send subscription notification', e));
            }

            return NextResponse.json({
                fulfilled: true,
                alreadyProcessed: false,
                creditsAdded: creditsToAdd,
                newBalance: result.updatedUser?.credits,
                // Include fields needed for session.update() in PaymentVerifier
                plan: result.updatedUser?.plan || 'FREE',
                isUnlimited: result.updatedUser?.plan === 'PRO' || result.updatedUser?.plan === 'PRO_PLUS',
                type: type,
                planName: planId ? (planId === 'pro' ? 'Pro' : planId === 'pro_plus' ? 'Pro+' : 'Free') : undefined,
            });

        } catch (error) {
            // If we get a unique constraint error, session was already processed
            if ((error as Error).message?.includes('Unique constraint')) {
                logger.info(`Session already processed (unique constraint): ${sessionId}`);
                return NextResponse.json({
                    fulfilled: true,
                    alreadyProcessed: true,
                    note: 'Payment was processed by another request'
                });
            }
            throw error;
        }

    } catch (error) {
        logger.error('Verify payment error', error);
        return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
    }
}
