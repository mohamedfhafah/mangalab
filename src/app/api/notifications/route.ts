import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getUserNotifications, createNotification } from '@/lib/comms/notifications';
import { NotificationType, NotificationPriority } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('notifications-api');

// GET /api/notifications - Fetch user's notifications
export async function GET(request: NextRequest) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const limit = parseInt(searchParams.get('limit') || '20');
        const offset = parseInt(searchParams.get('offset') || '0');
        const unreadOnly = searchParams.get('unreadOnly') === 'true';

        const result = await getUserNotifications(session.user.id, {
            limit,
            offset,
            unreadOnly,
        });

        return NextResponse.json(result);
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
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const { type, title, message, priority, metadata, actionUrl, userId: _userId } = body;

        // Only allow creating notifications for the current user
        const targetUserId = session.user.id;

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
