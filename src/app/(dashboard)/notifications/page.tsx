'use client';

import React from 'react';
import { useNotifications } from '@/providers/NotificationProvider';
import { Bell, Check, CheckCheck, X, ExternalLink, Zap, Package, AlertCircle, Download, Gift, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
    const { notifications, unreadCount, loading, markAsRead, markAllAsRead, dismiss } = useNotifications();

    const getNotificationIcon = (type: string) => {
        switch (type) {
            case 'PROCESSING_COMPLETED':
                return <Check size={20} className="text-green-400" />;
            case 'PROCESSING_STARTED':
            case 'PROCESSING_PROGRESS':
                return <Package size={20} className="text-blue-400 animate-pulse" />;
            case 'PROCESSING_FAILED':
                return <X size={20} className="text-red-400" />;
            case 'CREDITS_LOW':
            case 'CREDITS_HALF_USED':
                return <AlertCircle size={20} className="text-yellow-400" />;
            case 'CREDITS_DEPLETED':
                return <AlertCircle size={20} className="text-red-400" />;
            case 'CREDITS_ADDED':
                return <Zap size={20} className="text-green-400" />;
            case 'DOWNLOAD_READY':
                return <Download size={20} className="text-blue-400" />;
            case 'WELCOME':
            case 'ANNOUNCEMENT':
                return <Gift size={20} className="text-purple-400" />;
            default:
                return <Bell size={20} className="text-muted-foreground" />;
        }
    };

    const formatTime = (date: Date | string) => {
        const d = new Date(date);
        const now = new Date();
        const diffMs = now.getTime() - d.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return d.toLocaleDateString();
    };

    return (
        <div className="container max-w-4xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard" className="p-2 hover:bg-muted rounded-lg transition-colors">
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold">Notifications</h1>
                        <p className="text-sm text-muted-foreground">
                            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up!'}
                        </p>
                    </div>
                </div>
                {unreadCount > 0 && (
                    <button
                        onClick={() => markAllAsRead()}
                        className="flex items-center gap-2 px-4 py-2 text-sm bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors"
                    >
                        <CheckCheck size={16} />
                        Mark all as read
                    </button>
                )}
            </div>

            {/* Notification List */}
            <div className="space-y-2">
                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                        <Bell size={48} className="mb-4 opacity-50" />
                        <p className="text-lg font-medium">No notifications</p>
                        <p className="text-sm">You're all caught up!</p>
                    </div>
                ) : (
                    notifications.map((notification, index) => (
                        <motion.div
                            key={notification.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className={cn(
                                "relative group p-4 rounded-xl border border-border/50 hover:bg-muted/30 transition-colors cursor-pointer",
                                !notification.read && "bg-primary/5 border-primary/20"
                            )}
                            onClick={() => {
                                if (!notification.read) {
                                    markAsRead(notification.id);
                                }
                            }}
                        >
                            {/* Unread indicator */}
                            {!notification.read && (
                                <div className="absolute left-2 top-1/2 -translate-y-1/2 w-2 h-2 bg-primary rounded-full" />
                            )}

                            <div className="flex gap-4 pl-4">
                                {/* Icon */}
                                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                                    {getNotificationIcon(notification.type)}
                                </div>

                                {/* Content */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <p className={cn(
                                                "text-base",
                                                !notification.read ? "font-semibold" : "font-medium"
                                            )}>
                                                {notification.title}
                                            </p>
                                            <p className="text-sm text-muted-foreground mt-1">
                                                {notification.message}
                                            </p>
                                            <p className="text-xs text-muted-foreground/60 mt-2">
                                                {formatTime(notification.createdAt)}
                                            </p>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {notification.actionUrl && (
                                                <Link
                                                    href={notification.actionUrl}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="p-2 hover:bg-muted rounded-lg"
                                                >
                                                    <ExternalLink size={16} className="text-muted-foreground" />
                                                </Link>
                                            )}
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    dismiss(notification.id);
                                                }}
                                                className="p-2 hover:bg-muted rounded-lg"
                                            >
                                                <X size={16} className="text-muted-foreground" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    ))
                )}
            </div>
        </div>
    );
}
