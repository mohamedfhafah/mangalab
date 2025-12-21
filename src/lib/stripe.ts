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
