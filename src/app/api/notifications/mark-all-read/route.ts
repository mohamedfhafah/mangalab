import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { markAllAsRead } from '@/lib/comms/notifications';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('notifications-mark-all');

// POST /api/notifications/mark-all-read - Mark all as read
export async function POST() {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const count = await markAllAsRead(session.user.id);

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
