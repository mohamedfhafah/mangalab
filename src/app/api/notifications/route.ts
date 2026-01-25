import { NextRequest, NextResponse } from 'next/server';
import { getUserNotifications, createNotification } from '@/lib/comms/notifications';
import { NotificationType, NotificationPriority } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('notifications-api');
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

// GET /api/notifications - Fetch user's notifications
export async function GET(request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { session, userId } = authResult;

        const { searchParams } = new URL(request.url);
        const rawLimit = Number.parseInt(searchParams.get('limit') || '', 10);
        const rawOffset = Number.parseInt(searchParams.get('offset') || '', 10);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0
            ? Math.min(rawLimit, MAX_LIMIT)
            : DEFAULT_LIMIT;
        const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? rawOffset : 0;
        const unreadOnly = searchParams.get('unreadOnly') === 'true';

        const result = await getUserNotifications(userId, {
            limit,
            offset,
            unreadOnly,
        });

        const hasMore = offset + result.notifications.length < result.total;

        return NextResponse.json({
            ...result,
            hasMore,
        });
    } catch (error) {
        logger.error('Error fetching notifications', error);
        return NextResponse.json(
            { error: 'Failed to fetch notifications' },
            { status: 500 }
        );
    }
}

// POST /api/notifications - Create notification (internal/admin use)
export async function POST(request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { session, userId } = authResult;

        const body = await request.json();
        const { type, title, message, priority, metadata, actionUrl, userId: _userId } = body;

        // Only allow creating notifications for the current user
        const targetUserId = userId;

        if (!type || !title || !message) {
            return NextResponse.json(
                { error: 'Missing required fields: type, title, message' },
                { status: 400 }
            );
        }

        // Validate type
        if (!Object.values(NotificationType).includes(type)) {
            return NextResponse.json(
                { error: 'Invalid notification type' },
                { status: 400 }
            );
        }

        const notification = await createNotification({
            userId: targetUserId,
            type: type as NotificationType,
            title,
            message,
            priority: priority as NotificationPriority || NotificationPriority.MEDIUM,
            metadata,
            actionUrl,
        });

        return NextResponse.json({ success: true, notification });
    } catch (error) {
        logger.error('Error creating notification', error);
        return NextResponse.json(
            { error: 'Failed to create notification' },
            { status: 500 }
        );
    }
}
