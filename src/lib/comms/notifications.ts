import 'server-only';
import { prisma } from '@/lib/db/prisma';
import { NotificationType, NotificationPriority, Notification, Prisma } from '@prisma/client';
import { Resend } from 'resend';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('notifications');
const EMAIL_FROM = process.env.EMAIL_FROM || 'MangaLab <noreply@mangalab.dev>';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000';
let resend: Resend | null = null;

function getResendClient(): Resend | null {
    if (!process.env.RESEND_API_KEY) return null;
    if (!resend) {
        resend = new Resend(process.env.RESEND_API_KEY);
    }
    return resend;
}

// ============ TYPES ============

export interface CreateNotificationInput {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    priority?: NotificationPriority;
    metadata?: Record<string, unknown>;
    actionUrl?: string;
    sendEmail?: boolean;
}

// NotificationWithMeta is just an alias - Prisma's Notification already includes metadata as JsonValue
export type NotificationWithMeta = Notification;


// ============ NOTIFICATION TEMPLATES ============

export const NOTIFICATION_TEMPLATES = {
    // Processing
    PROCESSING_STARTED: (projectName: string, pageCount: number) => ({
        title: 'Processing Started',
        message: `Your project "${projectName}" with ${pageCount} pages has started processing.`,
        priority: NotificationPriority.LOW,
    }),
    PROCESSING_COMPLETED: (projectName: string, pageCount: number) => ({
        title: 'Processing Complete! 🎉',
        message: `Your project "${projectName}" is ready! ${pageCount} pages have been colorized.`,
        priority: NotificationPriority.MEDIUM,
    }),
    PROCESSING_FAILED: (projectName: string, error?: string) => ({
        title: 'Processing Failed',
        message: `Something went wrong with "${projectName}". ${error || 'Please try again.'}`,
        priority: NotificationPriority.HIGH,
    }),

    // Credits
    CREDITS_LOW: (remaining: number) => ({
        title: 'Credits Running Low',
        message: `You have ${remaining} credits remaining. Consider purchasing more to continue processing.`,
        priority: NotificationPriority.MEDIUM,
    }),
    CREDITS_HALF_USED: (used: number, total: number) => ({
        title: 'Credits Update',
        message: `You've used ${used} of your ${total} credits (50%).`,
        priority: NotificationPriority.LOW,
    }),
    CREDITS_DEPLETED: () => ({
        title: 'Credits Depleted!',
        message: 'You have no credits remaining. Purchase more to continue using MangaLab.',
        priority: NotificationPriority.CRITICAL,
    }),
    CREDITS_ADDED: (amount: number) => ({
        title: 'Credits Added! 💰',
        message: `${amount} credits have been added to your account.`,
        priority: NotificationPriority.LOW,
    }),

    // Downloads
    DOWNLOAD_READY: (projectName: string) => ({
        title: 'Download Ready',
        message: `Your download for "${projectName}" is ready.`,
        priority: NotificationPriority.MEDIUM,
    }),

    // System
    WELCOME: (userName: string) => ({
        title: 'Welcome to MangaLab! 👋',
        message: `Hi ${userName}! You have 3 free credits to get started. Enjoy colorizing your manga!`,
        priority: NotificationPriority.LOW,
    }),
};

// ============ CORE FUNCTIONS ============

/**
 * Create a notification for a user
 */
export async function createNotification(input: CreateNotificationInput): Promise<Notification> {
    const { userId, type, title, message, priority = NotificationPriority.MEDIUM, metadata, actionUrl, sendEmail = false } = input;

    const notification = await prisma.notification.create({
        data: {
            userId,
            type,
            title,
            message,
            priority,
            metadata: metadata as Prisma.InputJsonValue || undefined,
            actionUrl,
        },
    });

    // Send email for CRITICAL priority notifications
    if (priority === NotificationPriority.CRITICAL && sendEmail) {
        await sendEmailNotification(notification);
    }

    return notification;
}

/**
 * Get user's notifications with pagination
 */
export async function getUserNotifications(
    userId: string,
    options: {
        limit?: number;
        offset?: number;
        unreadOnly?: boolean;
    } = {}
): Promise<{ notifications: Notification[]; unreadCount: number; total: number }> {
    const { limit = 20, offset = 0, unreadOnly = false } = options;

    const whereClause = {
        userId,
        dismissed: false,
        ...(unreadOnly ? { read: false } : {}),
    };

    const [notifications, unreadCount, total] = await Promise.all([
        prisma.notification.findMany({
            where: whereClause,
            orderBy: { createdAt: 'desc' },
            take: limit,
            skip: offset,
        }),
        prisma.notification.count({
            where: { userId, read: false, dismissed: false },
        }),
        prisma.notification.count({
            where: whereClause,
        }),
    ]);

    return { notifications, unreadCount, total };
}

/**
 * Mark notification(s) as read
 */
export async function markAsRead(notificationId: string, userId: string): Promise<Notification | null> {
    const result = await prisma.notification.updateMany({
        where: { id: notificationId, userId },
        data: { read: true, readAt: new Date() },
    });

    if (result.count === 0) {
        return null;
    }

    return prisma.notification.findUnique({
        where: { id: notificationId },
    });
}

/**
 * Mark all notifications as read
 */
export async function markAllAsRead(userId: string): Promise<number> {
    const result = await prisma.notification.updateMany({
        where: { userId, read: false },
        data: { read: true, readAt: new Date() },
    });
    return result.count;
}

/**
 * Dismiss a notification
 */
export async function dismissNotification(notificationId: string, userId: string): Promise<Notification | null> {
    const result = await prisma.notification.updateMany({
        where: { id: notificationId, userId },
        data: { dismissed: true },
    });

    if (result.count === 0) {
        return null;
    }

    return prisma.notification.findUnique({
        where: { id: notificationId },
    });
}

/**
 * Delete old notifications (cleanup job)
 */
export async function cleanupOldNotifications(daysOld: number = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await prisma.notification.deleteMany({
        where: {
            createdAt: { lt: cutoffDate },
            read: true,
        },
    });
    return result.count;
}

// ============ HELPER FUNCTIONS ============

/**
 * Notify user about processing status
 */
export async function notifyProcessingStatus(
    userId: string,
    type: 'started' | 'completed' | 'failed',
    projectId: string,
    projectName: string,
    pageCount: number,
    error?: string
): Promise<Notification> {
    const typeMap = {
        started: NotificationType.PROCESSING_STARTED,
        completed: NotificationType.PROCESSING_COMPLETED,
        failed: NotificationType.PROCESSING_FAILED,
    };

    const templateMap = {
        started: NOTIFICATION_TEMPLATES.PROCESSING_STARTED(projectName, pageCount),
        completed: NOTIFICATION_TEMPLATES.PROCESSING_COMPLETED(projectName, pageCount),
        failed: NOTIFICATION_TEMPLATES.PROCESSING_FAILED(projectName, error),
    };

    const template = templateMap[type];

    return createNotification({
        userId,
        type: typeMap[type],
        title: template.title,
        message: template.message,
        priority: template.priority,
        metadata: { projectId, projectName, pageCount },
        actionUrl: `/projects/${projectId}`,
        sendEmail: type === 'failed',
    });
}

/**
 * Check and notify about credit usage
 */
export async function checkAndNotifyCredits(
    userId: string,
    currentCredits: number,
    creditsUsed: number,
    initialCredits?: number
): Promise<Notification | null> {
    // Skip notification for unlimited credits (admin users have -1)
    if (currentCredits < 0) {
        return null;
    }

    // Credits depleted
    if (currentCredits <= 0) {
        const template = NOTIFICATION_TEMPLATES.CREDITS_DEPLETED();
        return createNotification({
            userId,
            type: NotificationType.CREDITS_DEPLETED,
            title: template.title,
            message: template.message,
            priority: template.priority,
            sendEmail: true,
        });
    }

    // Credits running low (less than 10)
    if (currentCredits < 10 && currentCredits + creditsUsed >= 10) {
        const template = NOTIFICATION_TEMPLATES.CREDITS_LOW(currentCredits);
        return createNotification({
            userId,
            type: NotificationType.CREDITS_LOW,
            title: template.title,
            message: template.message,
            priority: template.priority,
            actionUrl: '/pricing',
        });
    }

    // Half credits used (if we know initial amount)
    if (initialCredits && currentCredits <= initialCredits / 2 && currentCredits + creditsUsed > initialCredits / 2) {
        const template = NOTIFICATION_TEMPLATES.CREDITS_HALF_USED(initialCredits - currentCredits, initialCredits);
        return createNotification({
            userId,
            type: NotificationType.CREDITS_HALF_USED,
            title: template.title,
            message: template.message,
            priority: template.priority,
        });
    }

    return null;
}

/**
 * Notify about credits added
 */
export async function notifyCreditsAdded(userId: string, amount: number): Promise<Notification> {
    const template = NOTIFICATION_TEMPLATES.CREDITS_ADDED(amount);
    return createNotification({
        userId,
        type: NotificationType.CREDITS_ADDED,
        title: template.title,
        message: template.message,
        priority: template.priority,
    });
}

/**
 * Send welcome notification to new user
 */
export async function sendWelcomeNotification(userId: string, userName: string): Promise<Notification> {
    const template = NOTIFICATION_TEMPLATES.WELCOME(userName);
    return createNotification({
        userId,
        type: NotificationType.WELCOME,
        title: template.title,
        message: template.message,
        priority: template.priority,
        actionUrl: '/projects/new',
    });
}

// ============ EMAIL INTEGRATION ============

/**
 * Send email notification (for CRITICAL priority)
 * Using a simple implementation - can be enhanced with Resend/SendGrid later
 */
async function sendEmailNotification(notification: Notification): Promise<boolean> {
    try {
        const resendClient = getResendClient();
        if (!resendClient) {
            logger.warn('RESEND_API_KEY not configured; skipping notification email', {
                notificationId: notification.id,
            });
            return false;
        }

        // Get user email
        const user = await prisma.user.findUnique({
            where: { id: notification.userId },
            select: { email: true, name: true },
        });

        if (!user?.email) {
            logger.warn('Missing user email for notification', {
                notificationId: notification.id,
                userId: notification.userId,
            });
            return false;
        }

        const actionUrl = notification.actionUrl
            ? `${APP_URL}${notification.actionUrl}`
            : null;

        const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111827;">
  <h2 style="margin: 0 0 12px;">${notification.title}</h2>
  <p style="margin: 0 0 16px;">${notification.message}</p>
  ${actionUrl ? `<a href="${actionUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px;">View</a>` : ''}
</div>`;

        const result = await resendClient.emails.send({
            from: EMAIL_FROM,
            to: user.email,
            subject: notification.title,
            html,
        });

        await prisma.notification.update({
            where: { id: notification.id },
            data: { emailSent: true },
        });

        logger.info('Notification email sent', {
            notificationId: notification.id,
            resendId: result?.data?.id,
        });

        return true;
    } catch (error) {
        logger.error('Failed to send email notification', error);
        return false;
    }
}

// ============ SSE STREAM HELPERS ============

/**
 * ⚠️ SCALABILITY WARNING: In-Memory SSE Connections
 * 
 * This implementation uses an in-memory Map to store active SSE connections.
 * This works fine for:
 * - Local development
 * - Single-server deployments
 * - Low-traffic applications
 * 
 * This DOES NOT work for:
 * - Vercel serverless (each function invocation is isolated)
 * - Kubernetes/clustered deployments (memory not shared between pods)
 * - High-availability setups with multiple instances
 * 
 * FOR PRODUCTION - Choose one of these alternatives:
 * 
 * 1. Redis Pub/Sub (Recommended for self-hosted):
 *    - npm install ioredis
 *    - Publish notifications to Redis channel
 *    - Each server subscribes and broadcasts to its local connections
 * 
 * 2. Pusher/Ably (Recommended for serverless):
 *    - npm install pusher / npm install ably
 *    - Real-time events handled by external service
 *    - Works across any deployment model
 * 
 * 3. Database Polling (Simple but less real-time):
 *    - Client polls /api/notifications every 30s
 *    - Less code, works everywhere, but higher latency
 * 
 * 4. Vercel KV + Polling:
 *    - Use Vercel KV for notification queue
 *    - Client polls at intervals
 */

// Store for active SSE connections
// WARNING: Only works within a single server instance!
const activeConnections = new Map<string, ReadableStreamDefaultController[]>();

/**
 * Register an SSE connection for a user
 */
export function registerSSEConnection(userId: string, controller: ReadableStreamDefaultController): void {
    const connections = activeConnections.get(userId) || [];
    connections.push(controller);
    activeConnections.set(userId, connections);
}

/**
 * Unregister an SSE connection
 */
export function unregisterSSEConnection(userId: string, controller: ReadableStreamDefaultController): void {
    const connections = activeConnections.get(userId) || [];
    const index = connections.indexOf(controller);
    if (index > -1) {
        connections.splice(index, 1);
        activeConnections.set(userId, connections);
    }
}

/**
 * Push notification to user's SSE connections
 */
export function pushToSSE(userId: string, notification: Notification): void {
    const connections = activeConnections.get(userId) || [];
    logger.debug(`[SSE] Pushing notification to ${connections.length} connections for user ${userId}`);

    if (connections.length === 0) {
        logger.debug(`[SSE] No active connections for user ${userId} - notification will appear on next page load`);
        return;
    }

    const data = `data: ${JSON.stringify(notification)}\n\n`;
    const encoder = new TextEncoder();

    for (const controller of connections) {
        try {
            controller.enqueue(encoder.encode(data));
            logger.debug('[SSE] Successfully pushed notification to client');
        } catch (error) {
            // Connection closed, will be cleaned up
            logger.error('[SSE] Push error', error);
        }
    }
}
