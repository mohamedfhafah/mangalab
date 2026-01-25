import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/billing/stripe';
import { withRateLimit } from '@/lib/security/rate-limit';
import { CREDIT_PACKS, SUBSCRIPTION_TIERS, BillingPeriod, getTierPrice } from '@/lib/billing/pricing';
import { createLogger } from '@/lib/utils/logger';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('checkout');

export async function POST(req: NextRequest) {
    // Rate limit: Prevent checkout abuse
    const rateLimitError = await withRateLimit('/api/checkout');
    if (rateLimitError) return rateLimitError;

    try {
        logger.info('Checkout request received');
        const authResult = await requireSession();
        if ('response' in authResult) {
            logger.warn('Checkout unauthorized: no user session');
            return authResult.response;
        }
        const { session, userId } = authResult;
        logger.debug('Checkout session resolved', userId ? 'found' : 'missing');

        const body = await req.json();
        logger.debug('Checkout payload received', body);
        const { packId, planId, billingPeriod = 'monthly' } = body;

        let lineItem;
        let mode: 'payment' | 'subscription' = 'payment';
        const metadata = {
            userId: session.user.id,
            type: 'CREDIT_PACK',
            credits: '0',
            plan: '',
            billingPeriod: billingPeriod,
        };

        if (packId) {
            // Credit Pack (one-time payment)
            const pack = CREDIT_PACKS.find(p => p.id === packId);
            if (!pack) {
                return NextResponse.json({ error: 'Invalid credit pack' }, { status: 400 });
            }

            lineItem = {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: `${pack.credits} Credits Pack`,
                        description: `One-time purchase of ${pack.credits} credits for MangaLab`,
                    },
                    unit_amount: Math.round(pack.price * 100),
                },
                quantity: 1,
            };
            metadata.type = 'CREDIT_PACK';
            metadata.credits = pack.credits.toString();

        } else if (planId) {
            // Subscription (monthly or yearly)
            const tier = Object.values(SUBSCRIPTION_TIERS).find(t => t.id === planId);
            if (!tier || tier.monthlyPrice === 0) {
                return NextResponse.json({ error: 'Invalid subscription plan' }, { status: 400 });
            }

            const period: BillingPeriod = billingPeriod === 'yearly' ? 'yearly' : 'monthly';
            const price = getTierPrice(tier, period);
            const interval = period === 'yearly' ? 'year' : 'month';

            lineItem = {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: `${tier.name} Plan (${period === 'yearly' ? 'Annual' : 'Monthly'})`,
                        description: `${period === 'yearly' ? 'Annual' : 'Monthly'} subscription to MangaLab ${tier.name} - ${tier.credits} credits/month`,
                    },
                    unit_amount: Math.round(price * 100),
                    recurring: {
                        interval: interval as 'month' | 'year',
                    },
                },
                quantity: 1,
            };
            mode = 'subscription';
            metadata.type = 'SUBSCRIPTION';
            metadata.plan = tier.id;
            metadata.credits = tier.credits.toString();
            metadata.billingPeriod = period;

        } else {
            return NextResponse.json({ error: 'Missing packId or planId' }, { status: 400 });
        }

        const checkoutSession = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [lineItem],
            mode: mode,
            success_url: `${process.env.NEXTAUTH_URL}/dashboard?success=true&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.NEXTAUTH_URL}/pricing?canceled=true`,
            customer_email: session.user.email || undefined,
            metadata: metadata,
        });

        return NextResponse.json({ url: checkoutSession.url });

    } catch (error) {
        logger.error('Stripe checkout error', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
