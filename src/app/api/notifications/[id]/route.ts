import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { markAsRead, dismissNotification } from '@/lib/comms/notifications';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('notification-detail');

// PATCH /api/notifications/[id] - Mark as read or dismiss
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = await params;
        const body = await request.json();
        const { action } = body; // 'read' or 'dismiss'

        if (!action || !['read', 'dismiss'].includes(action)) {
            return NextResponse.json(
                { error: 'Invalid action. Use "read" or "dismiss"' },
                { status: 400 }
            );
        }

        let notification;
        if (action === 'read') {
            notification = await markAsRead(id, session.user.id);
        } else {
            notification = await dismissNotification(id, session.user.id);
        }

        if (!notification) {
            return NextResponse.json(
                { error: 'Notification not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({ success: true, notification });
    } catch (error) {
        logger.error('Error updating notification', error);
        return NextResponse.json(
            { error: 'Failed to update notification' },
            { status: 500 }
        );
    }
}

// DELETE /api/notifications/[id] - Delete notification
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = await params;

        // Use dismiss instead of hard delete
        const notification = await dismissNotification(id, session.user.id);

        if (!notification) {
            return NextResponse.json(
                { error: 'Notification not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Error deleting notification', error);
        return NextResponse.json(
            { error: 'Failed to delete notification' },
            { status: 500 }
        );
    }
}
