import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('user-billing');

/**
 * Get user billing information
 */
export async function GET() {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: {
                plan: true,
                credits: true,
                isUnlimited: true,
                subscriptionStatus: true,
                subscriptionPeriodEnd: true,
                billingPeriod: true,
                stripeCustomerId: true,
            },
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        return NextResponse.json({
            plan: user.plan,
            credits: user.credits,
            isUnlimited: user.isUnlimited,
            subscriptionStatus: user.subscriptionStatus,
            subscriptionPeriodEnd: user.subscriptionPeriodEnd?.toISOString() || null,
            billingPeriod: user.billingPeriod,
            stripeCustomerId: user.stripeCustomerId,
        });

    } catch (error) {
        logger.error('Billing info error', error);
        return NextResponse.json({ error: 'Failed to fetch billing info' }, { status: 500 });
    }
}
