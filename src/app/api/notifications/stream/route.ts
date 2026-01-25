import { NextRequest } from 'next/server';
import { registerSSEConnection, unregisterSSEConnection } from '@/lib/comms/notifications';
import { requireSession } from '@/lib/api/guards';

// GET /api/notifications/stream - Server-Sent Events endpoint
export async function GET(request: NextRequest) {
    const authResult = await requireSession();
    if ('response' in authResult) {
        return authResult.response;
    }
    const { userId } = authResult;

    // Create a new readable stream
    const stream = new ReadableStream({
        start(controller) {
            // Register this connection
            registerSSEConnection(userId, controller);

            // Send initial connection message
            const encoder = new TextEncoder();
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'connected', userId })}\n\n`));

            // Keep connection alive with periodic pings
            const pingInterval = setInterval(() => {
                try {
                    controller.enqueue(encoder.encode(`: ping\n\n`));
                } catch {
                    clearInterval(pingInterval);
                }
            }, 30000); // Ping every 30 seconds

            // Handle client disconnect
            request.signal.addEventListener('abort', () => {
                clearInterval(pingInterval);
                unregisterSSEConnection(userId, controller);
                try {
                    controller.close();
                } catch {
                    // Already closed
                }
            });
        },
        cancel() {
            // Cleanup on cancel
            // Controller cleanup is handled in abort event
        },
    });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no', // Disable buffering for nginx
        },
    });
}
