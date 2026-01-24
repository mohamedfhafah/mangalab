'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { Notification } from '@prisma/client';
import { useSession } from 'next-auth/react';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('notifications');
const NOTIFICATIONS_TRANSPORT = process.env.NEXT_PUBLIC_NOTIFICATIONS_TRANSPORT || 'sse';
const DEFAULT_LIMIT = 50;

const normalizeInterval = (value: number, fallback: number): number =>
    Number.isFinite(value) && value > 0 ? value : fallback;

const NOTIFICATIONS_POLL_INTERVAL_MS = normalizeInterval(
    Number(process.env.NEXT_PUBLIC_NOTIFICATIONS_POLL_INTERVAL_MS),
    30000
);
const USE_POLLING = NOTIFICATIONS_TRANSPORT === 'polling';

// ============ TYPES ============

interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    loading: boolean;
    error: string | null;
    total: number;
    hasMore: boolean;
    fetchNotifications: (options?: FetchNotificationsOptions) => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    dismiss: (id: string) => Promise<void>;
    addNotification: (notification: Notification) => void;
}

interface NotificationProviderProps {
    children: React.ReactNode;
}

interface FetchNotificationsOptions {
    limit?: number;
    offset?: number;
    append?: boolean;
}

// ============ CONTEXT ============

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

// ============ HOOK ============

export function useNotifications() {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
}

// ============ PROVIDER ============

export function NotificationProvider({ children }: NotificationProviderProps) {
    const { data: _session, status } = useSession();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [total, setTotal] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const eventSourceRef = useRef<EventSource | null>(null);
    const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Fetch notifications from API
    const fetchNotifications = useCallback(async (options: FetchNotificationsOptions = {}) => {
        if (status !== 'authenticated') return;

        const { limit = DEFAULT_LIMIT, offset = 0, append = false } = options;

        try {
            setLoading(true);
            setError(null);
            const params = new URLSearchParams();
            params.set('limit', String(limit));
            params.set('offset', String(offset));
            const res = await fetch(`/api/notifications?${params.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch notifications');
            const data = await res.json();
            const nextNotifications = data.notifications || [];
            setNotifications(prev => (append ? [...prev, ...nextNotifications] : nextNotifications));
            setUnreadCount(data.unreadCount || 0);
            setTotal(data.total || 0);
            setHasMore(Boolean(data.hasMore));
        } catch (err) {
            logger.error('Failed to fetch notifications', err);
            setError('Failed to load notifications');
        } finally {
            setLoading(false);
        }
    }, [status]);

    // Add notification (from SSE or direct)
    const addNotification = useCallback((notification: Notification) => {
        setNotifications(prev => [notification, ...prev]);
        if (!notification.read) {
            setUnreadCount(prev => prev + 1);
        }
        setTotal(prev => prev + 1);

        // Show toast for real-time notifications
        showToast(notification);
    }, []);

    // Mark single notification as read
    const markAsRead = useCallback(async (id: string) => {
        try {
            const res = await fetch(`/api/notifications/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'read' }),
            });
            if (!res.ok) throw new Error('Failed to mark as read');

            setNotifications(prev =>
                prev.map(n => (n.id === id ? { ...n, read: true, readAt: new Date() } : n))
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (err) {
            logger.error('Failed to mark notification as read', err);
        }
    }, []);

    // Mark all as read
    const markAllAsRead = useCallback(async () => {
        try {
            const res = await fetch('/api/notifications/mark-all-read', {
                method: 'POST',
            });
            if (!res.ok) throw new Error('Failed to mark all as read');

            setNotifications(prev =>
                prev.map(n => ({ ...n, read: true, readAt: n.readAt || new Date() }))
            );
            setUnreadCount(0);
        } catch (err) {
            logger.error('Failed to mark all notifications as read', err);
        }
    }, []);

    // Dismiss notification
    const dismiss = useCallback(async (id: string) => {
        try {
            const res = await fetch(`/api/notifications/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'dismiss' }),
            });
            if (!res.ok) throw new Error('Failed to dismiss');

            setNotifications(prev => prev.filter(n => n.id !== id));
            setTotal(prev => Math.max(0, prev - 1));
            // Update unread count if dismissed was unread
            const dismissed = notifications.find(n => n.id === id);
            if (dismissed && !dismissed.read) {
                setUnreadCount(prev => Math.max(0, prev - 1));
            }
        } catch (err) {
            logger.error('Failed to dismiss notification', err);
        }
    }, [notifications]);

    // Connect to SSE stream
    const connectSSE = useCallback(() => {
        if (status !== 'authenticated') return;
        if (eventSourceRef.current) return;

        try {
            const eventSource = new EventSource('/api/notifications/stream');
            eventSourceRef.current = eventSource;

            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'connected') {
                        logger.info('Notification stream connected');
                    } else if (data.id) {
                        // It's a notification
                        addNotification(data as Notification);
                    }
                } catch {
                    // Ignore parse errors (pings, etc.)
                }
            };

            eventSource.onerror = () => {
                logger.warn('Notification stream error; reconnecting');
                eventSource.close();
                eventSourceRef.current = null;

                // Reconnect after 5 seconds
                reconnectTimeoutRef.current = setTimeout(() => {
                    connectSSE();
                }, 5000);
            };
        } catch (err) {
            logger.error('Failed to connect to notification stream', err);
        }
    }, [status, addNotification]);

    // Initial fetch and SSE connection
    useEffect(() => {
        if (status === 'authenticated') {
            fetchNotifications();
            if (USE_POLLING) {
                const pollInterval = setInterval(fetchNotifications, NOTIFICATIONS_POLL_INTERVAL_MS);
                return () => {
                    clearInterval(pollInterval);
                };
            }

            connectSSE();
        }

        return () => {
            if (eventSourceRef.current) {
                eventSourceRef.current.close();
                eventSourceRef.current = null;
            }
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
        };
    }, [status, fetchNotifications, connectSSE]);

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                unreadCount,
                loading,
                error,
                total,
                hasMore,
                fetchNotifications,
                markAsRead,
                markAllAsRead,
                dismiss,
                addNotification,
            }}
        >
            {children}
            <ToastContainer />
        </NotificationContext.Provider>
    );
}

// ============ TOAST SYSTEM ============

interface Toast {
    id: string;
    notification: Notification;
}

const _toastContainer: HTMLDivElement | null = null;
const toasts: Toast[] = [];
let toastUpdateCallback: (() => void) | null = null;

function showToast(notification: Notification) {
    const toast: Toast = {
        id: notification.id,
        notification,
    };
    toasts.push(toast);
    toastUpdateCallback?.();

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
        const index = toasts.findIndex(t => t.id === toast.id);
        if (index > -1) {
            toasts.splice(index, 1);
            toastUpdateCallback?.();
        }
    }, 5000);
}

function ToastContainer() {
    const [, forceUpdate] = useState({});

    useEffect(() => {
        toastUpdateCallback = () => forceUpdate({});
        return () => {
            toastUpdateCallback = null;
        };
    }, []);

    if (toasts.length === 0) return null;

    return (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
            {toasts.map(toast => (
                <ToastItem
                    key={toast.id}
                    notification={toast.notification}
                    onDismiss={() => {
                        const index = toasts.findIndex(t => t.id === toast.id);
                        if (index > -1) {
                            toasts.splice(index, 1);
                            forceUpdate({});
                        }
                    }}
                />
            ))}
        </div>
    );
}

function ToastItem({ notification, onDismiss }: { notification: Notification; onDismiss: () => void }) {
    const getTypeStyles = () => {
        switch (notification.type) {
            case 'PROCESSING_COMPLETED':
            case 'CREDITS_ADDED':
            case 'DOWNLOAD_READY':
                return 'bg-green-500/10 border-green-500/20 text-green-400';
            case 'CREDITS_LOW':
            case 'CREDITS_HALF_USED':
            case 'PROCESSING_STARTED':
            case 'PROCESSING_PROGRESS':
                return 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400';
            case 'PROCESSING_FAILED':
            case 'CREDITS_DEPLETED':
            case 'DOWNLOAD_FAILED':
                return 'bg-red-500/10 border-red-500/20 text-red-400';
            default:
                return 'bg-primary/10 border-primary/20 text-primary';
        }
    };

    const getIcon = () => {
        switch (notification.type) {
            case 'PROCESSING_COMPLETED':
                return '✅';
            case 'PROCESSING_STARTED':
            case 'PROCESSING_PROGRESS':
                return '⏳';
            case 'PROCESSING_FAILED':
                return '❌';
            case 'CREDITS_LOW':
            case 'CREDITS_HALF_USED':
                return '⚠️';
            case 'CREDITS_DEPLETED':
                return '🚨';
            case 'CREDITS_ADDED':
                return '💰';
            case 'DOWNLOAD_READY':
                return '📥';
            case 'WELCOME':
                return '👋';
            default:
                return '🔔';
        }
    };

    return (
        <div
            className={`p-4 rounded-lg border backdrop-blur-md shadow-lg animate-in slide-in-from-right fade-in duration-300 ${getTypeStyles()}`}
        >
            <div className="flex items-start gap-3">
                <span className="text-xl">{getIcon()}</span>
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">{notification.title}</p>
                    <p className="text-xs opacity-80 mt-0.5 line-clamp-2">{notification.message}</p>
                </div>
                <button
                    onClick={onDismiss}
                    className="text-current opacity-60 hover:opacity-100 transition-opacity"
                >
                    ✕
                </button>
            </div>
        </div>
    );
}
