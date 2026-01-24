import 'server-only';
import Stripe from 'stripe';

if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is missing. Please set it in your .env file.');
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    // API version - update when upgrading stripe package
    // Current package: stripe@20.1.0
    // Note: Type assertion used as types may not match installed package
    apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion,
    typescript: true,
});

export function getSubscriptionPeriodEnd(subscription: Stripe.Subscription): number | null {
    const legacyEnd = (subscription as Stripe.Subscription & { current_period_end?: number })
        .current_period_end;
    if (typeof legacyEnd === 'number') {
        return legacyEnd;
    }

    const itemEnd = subscription.items?.data?.[0]?.current_period_end;
    if (typeof itemEnd === 'number') {
        return itemEnd;
    }

    return subscription.cancel_at ?? null;
}

export function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
    const legacySubscription = (invoice as Stripe.Invoice & {
        subscription?: string | Stripe.Subscription;
    }).subscription;
    if (legacySubscription) {
        return typeof legacySubscription === 'string' ? legacySubscription : legacySubscription.id;
    }

    const parentSubscription = invoice.parent?.subscription_details?.subscription;
    if (!parentSubscription) {
        return null;
    }

    return typeof parentSubscription === 'string' ? parentSubscription : parentSubscription.id;
}
