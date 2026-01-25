import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { stripe } from '@/lib/billing/stripe';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('billing-portal');

/**
 * Stripe Customer Portal API
 * 
 * Creates a session to the Stripe Customer Portal where users can:
 * - View and update payment methods
 * - Cancel or pause subscription
 * - View invoice history
 * - Update billing information
 */
export async function POST() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId } = authResult;

        // Get user with Stripe customer ID
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { stripeCustomerId: true, email: true },
        });

        if (!user?.stripeCustomerId) {
            // If user doesn't have a Stripe customer ID, they haven't made any purchases
            return NextResponse.json({
                error: 'No billing history found. Please make a purchase first.'
            }, { status: 400 });
        }

        // Create a billing portal session
        const portalSession = await stripe.billingPortal.sessions.create({
            customer: user.stripeCustomerId,
            return_url: `${process.env.NEXTAUTH_URL}/billing`,
        });

        return NextResponse.json({ url: portalSession.url });

    } catch (error) {
        logger.error('Billing portal error', error);
        return NextResponse.json({ error: 'Failed to create portal session' }, { status: 500 });
    }
}
