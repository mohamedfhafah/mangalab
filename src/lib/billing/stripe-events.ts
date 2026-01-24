import 'server-only';
import { prisma } from '@/lib/db/prisma';
import type { StripeEventStatus } from '@prisma/client';

export type StripeEventProcessingResult = {
    shouldProcess: boolean;
    reason?: 'duplicate' | 'in_progress' | 'retry' | 'stale_retry';
};

const PROCESSING_TIMEOUT_MS = 15 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

const isUniqueConstraintError = (error: unknown): boolean => {
    if (!error || typeof error !== 'object') return false;
    return 'code' in error && (error as { code?: string }).code === 'P2002';
};

const normalizeErrorMessage = (error: unknown): string => {
    const message = error instanceof Error ? error.message : String(error);
    return message.length > MAX_ERROR_LENGTH ? message.slice(0, MAX_ERROR_LENGTH) : message;
};

export const stripeEventConstants = {
    PROCESSING_TIMEOUT_MS,
};

export async function beginStripeEventProcessing(
    eventId: string,
    eventType: string
): Promise<StripeEventProcessingResult> {
    if (!eventId) {
        throw new Error('Stripe event is missing an ID');
    }

    try {
        await prisma.processedStripeEvent.create({
            data: {
                eventId,
                eventType,
                status: 'PROCESSING',
            },
        });

        return { shouldProcess: true };
    } catch (error) {
        if (!isUniqueConstraintError(error)) {
            throw error;
        }

        const existing = await prisma.processedStripeEvent.findUnique({
            where: { eventId },
        });

        if (!existing) {
            return { shouldProcess: true };
        }

        if (existing.status === 'PROCESSED') {
            return { shouldProcess: false, reason: 'duplicate' };
        }

        if (existing.status === 'FAILED') {
            await prisma.processedStripeEvent.update({
                where: { eventId },
                data: {
                    status: 'PROCESSING',
                    lastError: null,
                },
            });
            return { shouldProcess: true, reason: 'retry' };
        }

        const lastUpdated = existing.updatedAt?.getTime?.() ?? 0;
        const isStale = lastUpdated > 0 && lastUpdated < Date.now() - PROCESSING_TIMEOUT_MS;

        if (isStale) {
            await prisma.processedStripeEvent.update({
                where: { eventId },
                data: {
                    status: 'PROCESSING',
                    lastError: null,
                },
            });
            return { shouldProcess: true, reason: 'stale_retry' };
        }

        return { shouldProcess: false, reason: 'in_progress' };
    }
}

export async function markStripeEventProcessed(eventId: string): Promise<void> {
    await prisma.processedStripeEvent.update({
        where: { eventId },
        data: {
            status: 'PROCESSED',
            processedAt: new Date(),
        },
    });
}

export async function markStripeEventFailed(
    eventId: string,
    error: unknown
): Promise<void> {
    const message = normalizeErrorMessage(error);
    await prisma.processedStripeEvent.update({
        where: { eventId },
        data: {
            status: 'FAILED',
            lastError: message,
        },
    });
}

export function isFinalStripeEventStatus(status: StripeEventStatus): boolean {
    return status === 'PROCESSED';
}
