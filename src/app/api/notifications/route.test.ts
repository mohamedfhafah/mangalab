import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { Notification, NotificationPriority, NotificationType } from '@prisma/client';

import { GET } from './route';
import { requireSession } from '@/lib/api/guards';
import { getUserNotifications } from '@/lib/comms/notifications';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
}));

vi.mock('@/lib/comms/notifications', () => ({
    getUserNotifications: vi.fn(),
    createNotification: vi.fn(),
}));

const requireSessionMock = vi.mocked(requireSession);
const getUserNotificationsMock = vi.mocked(getUserNotifications);

const baseUser = {
    id: 'user-1',
    name: 'Test User',
    email: 'user@example.com',
    plan: 'FREE',
    credits: 0,
    isUnlimited: false,
};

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

describe('notifications route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns hasMore when additional notifications exist', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: baseUser }, userId: 'user-1' });
        getUserNotificationsMock.mockResolvedValue({
            notifications: [baseNotification],
            unreadCount: 2,
            total: 3,
        });

        const request = new NextRequest('http://localhost/api/notifications?limit=1&offset=0');
        const response = await GET(request);
        const body = await response.json();

        expect(body).toEqual(expect.objectContaining({
            hasMore: true,
            total: 3,
            unreadCount: 2,
        }));
        expect(getUserNotificationsMock).toHaveBeenCalledWith('user-1', {
            limit: 1,
            offset: 0,
            unreadOnly: false,
        });
    });

    it('clamps pagination params', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: baseUser }, userId: 'user-1' });
        getUserNotificationsMock.mockResolvedValue({
            notifications: [],
            unreadCount: 0,
            total: 0,
        });

        const request = new NextRequest('http://localhost/api/notifications?limit=1000&offset=-10');
        await GET(request);

        expect(getUserNotificationsMock).toHaveBeenCalledWith('user-1', {
            limit: 100,
            offset: 0,
            unreadOnly: false,
        });
    });
});
