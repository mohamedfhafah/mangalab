import { NextResponse } from 'next/server';
import { markAllAsRead } from '@/lib/comms/notifications';
import { createLogger } from '@/lib/utils/logger';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('notifications-mark-all');

// POST /api/notifications/mark-all-read - Mark all as read
export async function POST() {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const count = await markAllAsRead(authResult.userId);

        return NextResponse.json({
            success: true,
            message: `Marked ${count} notifications as read`
        });
    } catch (error) {
        logger.error('Error marking all as read', error);
        return NextResponse.json(
            { error: 'Failed to mark all as read' },
            { status: 500 }
        );
    }
}
