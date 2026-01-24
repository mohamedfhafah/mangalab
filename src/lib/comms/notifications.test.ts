import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Notification, NotificationPriority, NotificationType } from '@prisma/client';

const prismaMock = vi.hoisted(() => ({
    notification: {
        create: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
        findUnique: vi.fn(),
        deleteMany: vi.fn(),
    },
    user: {
        findUnique: vi.fn(),
    },
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

import {
    checkAndNotifyCredits,
    cleanupOldNotifications,
    createNotification,
    dismissNotification,
    getUserNotifications,
    markAllAsRead,
    markAsRead,
    notifyCreditsAdded,
    notifyProcessingStatus,
    pushToSSE,
    registerSSEConnection,
    sendWelcomeNotification,
    unregisterSSEConnection,
} from './notifications';

const baseNotification: Notification = {
    id: 'notif-1',
    userId: 'user-1',
    type: NotificationType.PROCESSING_STARTED,
    priority: NotificationPriority.LOW,
    title: 'Title',
    message: 'Message',
    metadata: null,
    actionUrl: null,
    read: false,
    dismissed: false,
    emailSent: false,
    createdAt: new Date('2024-01-01T00:00:00Z'),
    readAt: null,
};

describe('notifications', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('creates notifications and sends email for critical priority', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);
        prismaMock.user.findUnique.mockResolvedValue({ email: 'user@example.com', name: 'User' });
        prismaMock.notification.update.mockResolvedValue(baseNotification);

        const result = await createNotification({
            userId: 'user-1',
            type: NotificationType.CREDITS_DEPLETED,
            title: 'Critical',
            message: 'All credits used',
            priority: NotificationPriority.CRITICAL,
            metadata: { foo: 'bar' },
            sendEmail: true,
        });

        expect(result).toBe(baseNotification);
        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                userId: 'user-1',
                priority: NotificationPriority.CRITICAL,
                metadata: { foo: 'bar' },
            }),
        }));
        expect(prismaMock.notification.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: baseNotification.id },
            data: { emailSent: true },
        }));
    });

    it('fetches user notifications with counts', async () => {
        prismaMock.notification.findMany.mockResolvedValue([baseNotification]);
        prismaMock.notification.count
            .mockResolvedValueOnce(2)
            .mockResolvedValueOnce(1);

        const result = await getUserNotifications('user-1', { limit: 10, offset: 5, unreadOnly: true });

        expect(result).toEqual({ notifications: [baseNotification], unreadCount: 2, total: 1 });
        expect(prismaMock.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { userId: 'user-1', dismissed: false, read: false },
            take: 10,
            skip: 5,
        }));
    });

    it('marks notifications as read', async () => {
        prismaMock.notification.updateMany.mockResolvedValue({ count: 1 });
        prismaMock.notification.findUnique.mockResolvedValue(baseNotification);

        const result = await markAsRead('notif-1', 'user-1');

        expect(result).toBe(baseNotification);
        expect(prismaMock.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'notif-1', userId: 'user-1' },
            data: { read: true, readAt: expect.any(Date) },
        }));
        expect(prismaMock.notification.findUnique).toHaveBeenCalledWith({
            where: { id: 'notif-1' },
        });
    });

    it('marks all notifications as read', async () => {
        prismaMock.notification.updateMany.mockResolvedValue({ count: 3 });

        const count = await markAllAsRead('user-1');

        expect(count).toBe(3);
        expect(prismaMock.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { userId: 'user-1', read: false },
        }));
    });

    it('dismisses notifications', async () => {
        prismaMock.notification.updateMany.mockResolvedValue({ count: 1 });
        prismaMock.notification.findUnique.mockResolvedValue(baseNotification);

        const result = await dismissNotification('notif-1', 'user-1');

        expect(result).toBe(baseNotification);
        expect(prismaMock.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'notif-1', userId: 'user-1' },
            data: { dismissed: true },
        }));
        expect(prismaMock.notification.findUnique).toHaveBeenCalledWith({
            where: { id: 'notif-1' },
        });
    });

    it('cleans up old notifications', async () => {
        prismaMock.notification.deleteMany.mockResolvedValue({ count: 2 });

        const result = await cleanupOldNotifications(7);

        expect(result).toBe(2);
        expect(prismaMock.notification.deleteMany).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({
                read: true,
                createdAt: expect.any(Object),
            }),
        }));
    });

    it('notifies processing failures with correct payloads', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        await notifyProcessingStatus('user-1', 'failed', 'project-1', 'Project', 3, 'oops');

        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                type: NotificationType.PROCESSING_FAILED,
                priority: NotificationPriority.HIGH,
                actionUrl: '/projects/project-1',
                metadata: expect.objectContaining({
                    projectId: 'project-1',
                }),
            }),
        }));
    });

    it('skips credit notifications for unlimited credits', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        const result = await checkAndNotifyCredits('user-1', -1, 5, 10);

        expect(result).toBeNull();
        expect(prismaMock.notification.create).not.toHaveBeenCalled();
    });

    it('notifies when credits are depleted', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        await checkAndNotifyCredits('user-1', 0, 1, 10);

        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                type: NotificationType.CREDITS_DEPLETED,
                priority: NotificationPriority.CRITICAL,
            }),
        }));
    });

    it('notifies when credits are running low', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        await checkAndNotifyCredits('user-1', 8, 3, 20);

        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                type: NotificationType.CREDITS_LOW,
                actionUrl: '/pricing',
            }),
        }));
    });

    it('notifies when half of the credits are used', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        await checkAndNotifyCredits('user-1', 10, 1, 20);

        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                type: NotificationType.CREDITS_HALF_USED,
            }),
        }));
    });

    it('sends welcome notifications', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        await sendWelcomeNotification('user-1', 'User');

        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                type: NotificationType.WELCOME,
                actionUrl: '/projects/new',
            }),
        }));
    });

    it('pushes notifications to active SSE connections', () => {
        const controllerA = { enqueue: vi.fn() } as unknown as ReadableStreamDefaultController;
        const controllerB = { enqueue: vi.fn() } as unknown as ReadableStreamDefaultController;

        registerSSEConnection('user-1', controllerA);
        registerSSEConnection('user-1', controllerB);
        unregisterSSEConnection('user-1', controllerA);

        pushToSSE('user-1', baseNotification);

        expect(controllerA.enqueue).not.toHaveBeenCalled();
        expect(controllerB.enqueue).toHaveBeenCalledTimes(1);

        unregisterSSEConnection('user-1', controllerB);
    });

    it('notifies credits added', async () => {
        prismaMock.notification.create.mockResolvedValue(baseNotification);

        await notifyCreditsAdded('user-1', 5);

        expect(prismaMock.notification.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                type: NotificationType.CREDITS_ADDED,
            }),
        }));
    });
});
