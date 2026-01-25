import 'server-only';
import Stripe from 'stripe';

if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is missing. Please set it in your .env file.');
}

const STRIPE_API_VERSION = process.env.STRIPE_API_VERSION || '2023-10-16';

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    // API version - update when upgrading stripe package
    // Current package: stripe@20.1.0
    apiVersion: STRIPE_API_VERSION as Stripe.LatestApiVersion,
    typescript: true,
});

const SUBSCRIPTION_STATUS_PRIORITY: Stripe.Subscription.Status[] = [
    'active',
    'trialing',
    'past_due',
    'unpaid',
    'paused',
    'incomplete',
    'incomplete_expired',
    'canceled',
];

function getStatusRank(status: Stripe.Subscription.Status): number {
    const index = SUBSCRIPTION_STATUS_PRIORITY.indexOf(status);
    return index === -1 ? SUBSCRIPTION_STATUS_PRIORITY.length : index;
}

function getSubscriptionTimestamp(subscription: Stripe.Subscription): number {
    const timestamps = [
        subscription.current_period_start,
        subscription.current_period_end,
        subscription.canceled_at,
        subscription.ended_at,
        subscription.created,
    ].filter((value): value is number => typeof value === 'number');

    return timestamps.length ? Math.max(...timestamps) : 0;
}

export function selectPreferredSubscription(
    subscriptions: Stripe.Subscription[]
): Stripe.Subscription | null {
    if (!subscriptions.length) {
        return null;
    }

    return subscriptions.reduce((best, current) => {
        const bestRank = getStatusRank(best.status);
        const currentRank = getStatusRank(current.status);

        if (currentRank < bestRank) {
            return current;
        }

        if (currentRank > bestRank) {
            return best;
        }

        const bestTimestamp = getSubscriptionTimestamp(best);
        const currentTimestamp = getSubscriptionTimestamp(current);

        return currentTimestamp > bestTimestamp ? current : best;
    }, subscriptions[0]);
}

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
