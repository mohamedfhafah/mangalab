'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { PaymentSuccessModal } from './PaymentSuccessModal';

/**
 * PaymentVerifier Component
 * 
 * This component runs on the client side when a user returns from Stripe checkout.
 * It detects the `success=true&session_id=xxx` query parameters and calls the
 * verify-payment API to ensure the payment is fulfilled even if the webhook failed.
 * 
 * IMPORTANT: After successful payment, we call session.update() to refresh the
 * NextAuth JWT cache immediately, so the dashboard shows updated credits/plan
 * without waiting for the 5-minute cache TTL.
 */
export function PaymentVerifier() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { update: updateSession } = useSession();
    const hasVerified = useRef(false);

    // Modal state
    const [showModal, setShowModal] = useState(false);
    const [paymentData, setPaymentData] = useState<{
        creditsAdded: number;
        newBalance: number;
        type?: 'credits' | 'subscription';
        planName?: string;
    } | null>(null);

    useEffect(() => {
        const success = searchParams.get('success');
        const sessionId = searchParams.get('session_id');

        // Only verify once per page load
        if (success === 'true' && sessionId && !hasVerified.current) {
            hasVerified.current = true;
            verifyPayment(sessionId);
        }
    }, [searchParams]);

    async function refreshSessionFromBilling(fallback?: { credits?: number; plan?: string; isUnlimited?: boolean }) {
        try {
            const res = await fetch('/api/user/billing', { cache: 'no-store' });
            const billing = res.ok ? await res.json() : null;

            const credits = billing?.credits ?? fallback?.credits ?? 0;
            const plan = billing?.plan ?? fallback?.plan;
            const isUnlimited = billing?.isUnlimited ?? fallback?.isUnlimited ?? false;

            // Force-refresh the NextAuth session so server components immediately see new plan/credits
            await updateSession({
                credits,
                plan,
                isUnlimited,
            }).catch((e) => console.error('[PaymentVerifier] Session update failed:', e));

            // Re-render server components (dashboard, header) with fresh session/token
            // Also drop query params so we don’t re-verify on manual refresh
            queueMicrotask(() => {
                router.replace('/dashboard');
                router.refresh();
            });

            return billing ?? { credits, plan, isUnlimited };
        } catch (error) {
            console.error('[PaymentVerifier] Billing refresh error:', error);
            return null;
        }
    }

    async function verifyPayment(sessionId: string) {
        try {
            console.log('🔄 [PaymentVerifier] Verifying payment...');

            const res = await fetch(`/api/verify-payment?session_id=${sessionId}`);
            const data = await res.json();

            if (!res.ok) {
                console.error('[PaymentVerifier] Verification failed:', data.error);
                return;
            }

            if (data.fulfilled) {
                const billing = await refreshSessionFromBilling({
                    credits: data.newBalance,
                    plan: data.plan,
                    isUnlimited: data.isUnlimited,
                });

                if (data.alreadyProcessed) {
                    console.log('✅ [PaymentVerifier] Payment was already processed by webhook');
                    setPaymentData({
                        creditsAdded: 0, // Already added
                        newBalance: billing?.credits ?? data.credits ?? data.newBalance ?? 0,
                        type: 'credits',
                    });
                } else {
                    console.log(`✅ [PaymentVerifier] Payment fulfilled! +${data.creditsAdded} credits. New balance: ${data.newBalance}`);
                    setPaymentData({
                        creditsAdded: data.creditsAdded,
                        newBalance: billing?.credits ?? data.newBalance ?? 0,
                        type: data.type === 'SUBSCRIPTION' ? 'subscription' : 'credits',
                        planName: data.planName,
                    });
                }
                setShowModal(true);
            } else {
                console.warn('[PaymentVerifier] Payment not fulfilled:', data.reason);
            }
        } catch (error) {
            console.error('[PaymentVerifier] Verification error:', error);
        }
    }

    function handleCloseModal() {
        setShowModal(false);
        // Clean up URL and refresh to show updated data
        router.replace('/dashboard');
        router.refresh();
    }

    return (
        <>
            {paymentData && (
                <PaymentSuccessModal
                    isOpen={showModal}
                    onClose={handleCloseModal}
                    creditsAdded={paymentData.creditsAdded}
                    newBalance={paymentData.newBalance}
                    type={paymentData.type}
                    planName={paymentData.planName}
                />
            )}
        </>
    );
}
