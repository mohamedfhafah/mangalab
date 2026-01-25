import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';

const originalKey = process.env.STRIPE_SECRET_KEY;

async function loadStripeModule() {
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    vi.resetModules();
    return await import('./stripe');
}

function makeApiList<T>(data: T[]): Stripe.ApiList<T> {
    return {
        object: 'list',
        data,
        has_more: false,
        url: '/v1/test',
    } as Stripe.ApiList<T>;
}

function makeSubscriptionItem(
    overrides: Partial<Stripe.SubscriptionItem> = {}
): Stripe.SubscriptionItem {
    return {
        id: 'si_base',
        object: 'subscription_item',
        billing_thresholds: null,
        created: 1,
        current_period_start: 1,
        current_period_end: 1,
        discounts: [],
        metadata: {},
        plan: {} as Stripe.Plan,
        price: {} as Stripe.Price,
        subscription: 'sub_base',
        tax_rates: null,
        ...overrides,
    } as Stripe.SubscriptionItem;
}

function makeSubscription(overrides: Partial<Stripe.Subscription>): Stripe.Subscription {
    return {
        id: 'sub_base',
        object: 'subscription',
        status: 'active',
        items: makeApiList([makeSubscriptionItem()]),
        created: 1,
        cancel_at_period_end: false,
        customer: 'cus_1',
        livemode: false,
        metadata: {},
        ...overrides,
    } as Stripe.Subscription;
}

describe('selectPreferredSubscription', () => {
    let selectPreferredSubscription: typeof import('./stripe').selectPreferredSubscription;

    beforeEach(async () => {
        const stripeModule = await loadStripeModule();
        selectPreferredSubscription = stripeModule.selectPreferredSubscription;
    });

    afterEach(() => {
        if (originalKey === undefined) {
            delete process.env.STRIPE_SECRET_KEY;
        } else {
            process.env.STRIPE_SECRET_KEY = originalKey;
        }
    });

    it('returns null when no subscriptions exist', () => {
        expect(selectPreferredSubscription([])).toBeNull();
    });

    it('prefers active over canceled subscriptions', () => {
        const canceled = makeSubscription({ id: 'sub_canceled', status: 'canceled', created: 50 });
        const active = makeSubscription({ id: 'sub_active', status: 'active', created: 10 });

        const selected = selectPreferredSubscription([canceled, active]);

        expect(selected?.id).toBe('sub_active');
    });

    it('prefers trialing over past_due subscriptions', () => {
        const pastDue = makeSubscription({ id: 'sub_past_due', status: 'past_due', created: 20 });
        const trialing = makeSubscription({ id: 'sub_trial', status: 'trialing', created: 10 });

        const selected = selectPreferredSubscription([pastDue, trialing]);

        expect(selected?.id).toBe('sub_trial');
    });

    it('picks the most recent subscription when status is equal', () => {
        const older = makeSubscription({
            id: 'sub_old',
            status: 'active',
            items: makeApiList([makeSubscriptionItem({ current_period_end: 100 })]),
        });
        const newer = makeSubscription({
            id: 'sub_new',
            status: 'active',
            items: makeApiList([makeSubscriptionItem({ current_period_end: 200 })]),
        });

        const selected = selectPreferredSubscription([older, newer]);

        expect(selected?.id).toBe('sub_new');
    });
});
