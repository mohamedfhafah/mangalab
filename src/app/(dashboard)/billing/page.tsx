'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button, Card } from '@/components/ui';
import {
    CreditCard,
    Calendar,
    Zap,
    Crown,
    Sparkles,
    ExternalLink,
    CheckCircle2,
    AlertTriangle,
    Clock,
    RefreshCw,
    XCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('billing-page');

interface BillingInfo {
    plan: string;
    subscriptionStatus: string | null;
    subscriptionPeriodEnd: string | null;
    billingPeriod: string | null;
    credits: number;
    stripeCustomerId: string | null;
}

const planDetails: Record<string, { name: string; icon: typeof Sparkles; color: string; credits: number }> = {
    FREE: { name: 'Free', icon: Sparkles, color: 'text-zinc-400', credits: 3 },
    PRO: { name: 'Pro', icon: Zap, color: 'text-yellow-500', credits: 55 },
    PRO_PLUS: { name: 'Pro+', icon: Crown, color: 'text-purple-500', credits: 150 },
};

const statusConfig: Record<string, { label: string; color: string; icon: typeof CheckCircle2 }> = {
    ACTIVE: { label: 'Active', color: 'text-green-500 bg-green-500/10 border-green-500/20', icon: CheckCircle2 },
    PAST_DUE: { label: 'Past Due', color: 'text-amber-500 bg-amber-500/10 border-amber-500/20', icon: AlertTriangle },
    CANCELED: { label: 'Canceled', color: 'text-red-500 bg-red-500/10 border-red-500/20', icon: XCircle },
    TRIALING: { label: 'Trial', color: 'text-blue-500 bg-blue-500/10 border-blue-500/20', icon: Clock },
    NONE: { label: 'No Subscription', color: 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20', icon: Clock },
};

export default function BillingPage() {
    const { status } = useSession();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [portalLoading, setPortalLoading] = useState(false);
    const [cancelLoading, setCancelLoading] = useState(false);
    const [billingInfo, setBillingInfo] = useState<BillingInfo | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        } else if (status === 'authenticated') {
            fetchBillingInfo();
        }
    }, [status, router]);

    async function fetchBillingInfo() {
        try {
            setError(null);
            const res = await fetch('/api/user/billing', { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                logger.debug('Fetched billing data', data);
                setBillingInfo(data);
            } else {
                const errorData = await res.json();
                setError(errorData.error || 'Failed to fetch billing info');
            }
        } catch (err) {
            logger.error('Failed to fetch billing info', err);
            setError('Failed to load billing information');
        } finally {
            setLoading(false);
        }
    }

    async function openCustomerPortal() {
        try {
            setPortalLoading(true);
            const res = await fetch('/api/billing/portal', { method: 'POST' });
            const data = await res.json();

            if (data.url) {
                window.location.href = data.url;
            } else {
                alert(data.error || 'Failed to open billing portal');
            }
        } catch (err) {
            logger.error('Failed to open portal', err);
            alert('Failed to open billing portal');
        } finally {
            setPortalLoading(false);
        }
    }

    async function cancelSubscription() {
        if (!confirm('Are you sure you want to cancel your subscription? You will keep access until the end of your current billing period.')) {
            return;
        }

        try {
            setCancelLoading(true);
            const res = await fetch('/api/billing/cancel', { method: 'POST' });
            const data = await res.json();

            if (data.success) {
                alert(`Subscription canceled. You will have access until ${new Date(data.cancelAt).toLocaleDateString()}`);
                fetchBillingInfo(); // Refresh data
            } else {
                alert(data.error || 'Failed to cancel subscription');
            }
        } catch (err) {
            logger.error('Failed to cancel subscription', err);
            alert('Failed to cancel subscription');
        } finally {
            setCancelLoading(false);
        }
    }

    if (status === 'loading' || loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <RefreshCw className="animate-spin text-primary" size={32} />
            </div>
        );
    }

    if (error) {
        return (
            <div className="pt-24 pb-12 px-4 md:px-6 max-w-4xl mx-auto">
                <Card className="p-6 bg-red-500/10 border-red-500/20">
                    <p className="text-red-500">{error}</p>
                    <Button onClick={fetchBillingInfo} className="mt-4">Retry</Button>
                </Card>
            </div>
        );
    }

    const plan = planDetails[billingInfo?.plan || 'FREE'];
    const PlanIcon = plan.icon;
    const subscriptionStatus = statusConfig[billingInfo?.subscriptionStatus || 'NONE'];
    const StatusIcon = subscriptionStatus.icon;
    const hasActiveSubscription = billingInfo?.subscriptionStatus === 'ACTIVE' || billingInfo?.subscriptionStatus === 'PAST_DUE';
    const isCanceled = billingInfo?.subscriptionStatus === 'CANCELED';

    return (
        <div className="pt-24 pb-12 px-4 md:px-6 max-w-4xl mx-auto space-y-8">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-foreground mb-2">Billing & Subscription</h1>
                <p className="text-muted-foreground">Manage your subscription, payment method, and billing history.</p>
            </div>

            {/* Current Plan Card */}
            <Card className="p-6 bg-card border-border">
                <div className="flex items-start justify-between mb-6">
                    <div className="flex items-center gap-4">
                        <div className={cn(
                            "w-14 h-14 rounded-2xl flex items-center justify-center border",
                            plan.color === 'text-yellow-500' ? 'bg-yellow-500/10 border-yellow-500/20' :
                                plan.color === 'text-purple-500' ? 'bg-purple-500/10 border-purple-500/20' :
                                    'bg-muted border-border'
                        )}>
                            <PlanIcon size={28} className={plan.color} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-foreground">{plan.name} Plan</h2>
                            <p className="text-muted-foreground">{plan.credits} credits per month</p>
                        </div>
                    </div>

                    {billingInfo?.subscriptionStatus && billingInfo.subscriptionStatus !== 'NONE' && (
                        <div className={cn(
                            "flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm font-medium",
                            subscriptionStatus.color
                        )}>
                            <StatusIcon size={14} />
                            {subscriptionStatus.label}
                        </div>
                    )}
                </div>

                {/* Subscription Details */}
                {(hasActiveSubscription || isCanceled) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-muted/30 rounded-xl mb-6">
                        <div>
                            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Billing Period</div>
                            <div className="font-semibold text-foreground">
                                {billingInfo?.billingPeriod === 'YEARLY' ? 'Annual' : 'Monthly'}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
                                {isCanceled ? 'Access Ends' : 'Next Billing Date'}
                            </div>
                            <div className="font-semibold text-foreground">
                                {billingInfo?.subscriptionPeriodEnd
                                    ? new Date(billingInfo.subscriptionPeriodEnd).toLocaleDateString('en-US', {
                                        month: 'long',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })
                                    : 'N/A'
                                }
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Current Credits</div>
                            <div className="font-semibold text-foreground flex items-center gap-2">
                                <Zap size={16} className="text-amber-500" />
                                {billingInfo?.credits.toLocaleString()}
                            </div>
                        </div>
                    </div>
                )}

                {/* Canceled Warning */}
                {isCanceled && billingInfo?.subscriptionPeriodEnd && (
                    <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl mb-6">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="text-amber-500 mt-0.5" size={20} />
                            <div>
                                <p className="font-semibold text-amber-500">Subscription Canceled</p>
                                <p className="text-sm text-muted-foreground mt-1">
                                    Your subscription has been canceled. You will continue to have access to {plan.name} features until {new Date(billingInfo.subscriptionPeriodEnd).toLocaleDateString()}. After that, you'll be moved to the Free plan.
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-3">
                    {billingInfo?.stripeCustomerId ? (
                        <>
                            <Button
                                onClick={openCustomerPortal}
                                isLoading={portalLoading}
                                variant="secondary"
                                className="flex items-center gap-2"
                            >
                                <CreditCard size={16} />
                                Manage Payment
                                <ExternalLink size={14} />
                            </Button>

                            {hasActiveSubscription && !isCanceled && (
                                <>
                                    <Button
                                        onClick={async () => {
                                            const targetPeriod = billingInfo?.billingPeriod === 'YEARLY' ? 'monthly' : 'yearly';
                                            const confirmMsg = targetPeriod === 'yearly'
                                                ? 'Switch to yearly billing? You will save with annual billing!'
                                                : 'Switch to monthly billing?';
                                            if (!confirm(confirmMsg)) return;

                                            try {
                                                setPortalLoading(true);
                                                const res = await fetch('/api/billing/switch', {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ targetPeriod }),
                                                });
                                                const data = await res.json();
                                                if (res.ok) {
                                                    alert(data.message);
                                                    fetchBillingInfo();
                                                } else {
                                                    alert(data.error || 'Failed to switch billing period');
                                                }
                                            } catch {
                                                alert('Failed to switch billing period');
                                            } finally {
                                                setPortalLoading(false);
                                            }
                                        }}
                                        variant="secondary"
                                        className="flex items-center gap-2 text-blue-500 hover:text-blue-400 hover:bg-blue-500/10"
                                    >
                                        <RefreshCw size={16} />
                                        Switch to {billingInfo?.billingPeriod === 'YEARLY' ? 'Monthly' : 'Yearly'}
                                    </Button>

                                    <Button
                                        onClick={cancelSubscription}
                                        isLoading={cancelLoading}
                                        variant="secondary"
                                        className="flex items-center gap-2 text-red-500 hover:text-red-400 hover:bg-red-500/10"
                                    >
                                        <XCircle size={16} />
                                        Cancel Subscription
                                    </Button>
                                </>
                            )}
                        </>
                    ) : (
                        <div className="text-sm text-muted-foreground">
                            No billing history yet. <Link href="/pricing" className="text-primary hover:underline">Subscribe to a plan</Link> to manage billing.
                        </div>
                    )}

                    <Link href="/pricing">
                        <Button variant="cosmic">
                            {billingInfo?.plan === 'FREE' ? 'Upgrade Plan' : (isCanceled ? 'Resubscribe' : 'Change Plan')}
                        </Button>
                    </Link>
                </div>
            </Card>

            {/* What's Included Card */}
            <Card className="p-6 bg-card border-border">
                <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                    <Calendar size={20} className="text-primary" />
                    What's Included
                </h3>
                <ul className="space-y-3">
                    <li className="flex items-center gap-3 text-foreground">
                        <CheckCircle2 size={16} className="text-green-500" />
                        {plan.credits} credits renewed monthly
                    </li>
                    <li className="flex items-center gap-3 text-foreground">
                        <CheckCircle2 size={16} className="text-green-500" />
                        HD{billingInfo?.plan === 'PRO' ? '+' : billingInfo?.plan === 'PRO_PLUS' ? '/4K' : ''} resolution processing
                    </li>
                    <li className="flex items-center gap-3 text-foreground">
                        <CheckCircle2 size={16} className="text-green-500" />
                        All colorization styles
                    </li>
                    <li className="flex items-center gap-3 text-foreground">
                        <CheckCircle2 size={16} className="text-green-500" />
                        Translation to 10+ languages
                    </li>
                    {billingInfo?.plan !== 'FREE' && (
                        <li className="flex items-center gap-3 text-foreground">
                            <CheckCircle2 size={16} className="text-green-500" />
                            Priority support
                        </li>
                    )}
                </ul>
            </Card>

            {/* FAQ */}
            <Card className="p-6 bg-card border-border">
                <h3 className="text-lg font-bold text-foreground mb-4">Billing FAQ</h3>
                <div className="space-y-4">
                    <div>
                        <h4 className="font-semibold text-foreground mb-1">How do I cancel my subscription?</h4>
                        <p className="text-sm text-muted-foreground">
                            Click "Cancel Subscription" above. You'll keep access until the end of your billing period.
                        </p>
                    </div>
                    <div>
                        <h4 className="font-semibold text-foreground mb-1">What happens when I cancel?</h4>
                        <p className="text-sm text-muted-foreground">
                            You'll keep access to your plan features until the end of your billing period. After that, you'll be moved to the Free plan but keep any remaining credits.
                        </p>
                    </div>
                    <div>
                        <h4 className="font-semibold text-foreground mb-1">How do I update my payment method?</h4>
                        <p className="text-sm text-muted-foreground">
                            Click "Manage Payment" to securely update your card through our payment provider, Stripe.
                        </p>
                    </div>
                    <div>
                        <h4 className="font-semibold text-foreground mb-1">Can I resubscribe after canceling?</h4>
                        <p className="text-sm text-muted-foreground">
                            Yes! Just go to the Pricing page and select your plan again.
                        </p>
                    </div>
                </div>
            </Card>
        </div>
    );
}
