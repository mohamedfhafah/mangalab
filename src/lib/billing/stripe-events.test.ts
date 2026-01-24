import { describe, it, expect, vi, beforeEach } from 'vitest';

const prismaMock = vi.hoisted(() => ({
    processedStripeEvent: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
    },
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

import {
    beginStripeEventProcessing,
    markStripeEventFailed,
    markStripeEventProcessed,
    stripeEventConstants,
} from './stripe-events';

describe('stripe event idempotency', () => {
    beforeEach(() => {
        prismaMock.processedStripeEvent.create.mockReset();
        prismaMock.processedStripeEvent.findUnique.mockReset();
        prismaMock.processedStripeEvent.update.mockReset();
    });

    it('allows processing for a new event', async () => {
        prismaMock.processedStripeEvent.create.mockResolvedValue({ id: 'evt_1' });

        const result = await beginStripeEventProcessing('evt_1', 'checkout.session.completed');

        expect(result.shouldProcess).toBe(true);
        expect(prismaMock.processedStripeEvent.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                eventId: 'evt_1',
                eventType: 'checkout.session.completed',
                status: 'PROCESSING',
            }),
        }));
    });

    it('skips already processed events', async () => {
        prismaMock.processedStripeEvent.create.mockRejectedValue({ code: 'P2002' });
        prismaMock.processedStripeEvent.findUnique.mockResolvedValue({
            eventId: 'evt_dup',
            status: 'PROCESSED',
            updatedAt: new Date(),
        });

        const result = await beginStripeEventProcessing('evt_dup', 'invoice.paid');

        expect(result.shouldProcess).toBe(false);
        expect(result.reason).toBe('duplicate');
    });

    it('retries failed events', async () => {
        prismaMock.processedStripeEvent.create.mockRejectedValue({ code: 'P2002' });
        prismaMock.processedStripeEvent.findUnique.mockResolvedValue({
            eventId: 'evt_failed',
            status: 'FAILED',
            updatedAt: new Date(),
        });

        const result = await beginStripeEventProcessing('evt_failed', 'invoice.paid');

        expect(result.shouldProcess).toBe(true);
        expect(result.reason).toBe('retry');
        expect(prismaMock.processedStripeEvent.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { eventId: 'evt_failed' },
            data: expect.objectContaining({ status: 'PROCESSING', lastError: null }),
        }));
    });

    it('retries stale processing events', async () => {
        prismaMock.processedStripeEvent.create.mockRejectedValue({ code: 'P2002' });
        prismaMock.processedStripeEvent.findUnique.mockResolvedValue({
            eventId: 'evt_stale',
            status: 'PROCESSING',
            updatedAt: new Date(Date.now() - stripeEventConstants.PROCESSING_TIMEOUT_MS - 1000),
        });

        const result = await beginStripeEventProcessing('evt_stale', 'invoice.paid');

        expect(result.shouldProcess).toBe(true);
        expect(result.reason).toBe('stale_retry');
        expect(prismaMock.processedStripeEvent.update).toHaveBeenCalled();
    });

    it('skips in-progress events', async () => {
        prismaMock.processedStripeEvent.create.mockRejectedValue({ code: 'P2002' });
        prismaMock.processedStripeEvent.findUnique.mockResolvedValue({
            eventId: 'evt_progress',
            status: 'PROCESSING',
            updatedAt: new Date(),
        });

        const result = await beginStripeEventProcessing('evt_progress', 'invoice.paid');

        expect(result.shouldProcess).toBe(false);
        expect(result.reason).toBe('in_progress');
    });

    it('marks events as processed', async () => {
        prismaMock.processedStripeEvent.update.mockResolvedValue({});

        await markStripeEventProcessed('evt_done');

        expect(prismaMock.processedStripeEvent.update).toHaveBeenCalledWith({
            where: { eventId: 'evt_done' },
            data: expect.objectContaining({ status: 'PROCESSED' }),
        });
    });

    it('stores truncated errors on failure', async () => {
        prismaMock.processedStripeEvent.update.mockResolvedValue({});
        const longError = 'x'.repeat(600);

        await markStripeEventFailed('evt_fail', longError);

        const updateCall = prismaMock.processedStripeEvent.update.mock.calls[0][0];
        expect(updateCall.where).toEqual({ eventId: 'evt_fail' });
        expect(updateCall.data.status).toBe('FAILED');
        expect(updateCall.data.lastError.length).toBe(500);
    });
});
