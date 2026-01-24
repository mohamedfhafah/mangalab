'use client';

import React, { useState } from 'react';
import { useNotifications } from '@/providers/NotificationProvider';
import { Bell, Check, CheckCheck, X, ExternalLink, Zap, Package, AlertCircle, Download, Gift, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';

const PAGE_SIZE = 20;

export default function NotificationsPage() {
    const { notifications, unreadCount, loading, error, hasMore, fetchNotifications, markAsRead, markAllAsRead, dismiss } = useNotifications();
    const t = useTranslations('notifications');
    const pageT = useTranslations('notifications.page');
    const locale = useLocale();
    const router = useRouter();
    const [isLoadingMore, setIsLoadingMore] = useState(false);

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

        if (diffMins < 1) return t('time.justNow');
        if (diffMins < 60) return t('time.minutesAgo', { count: diffMins });
        if (diffHours < 24) return t('time.hoursAgo', { count: diffHours });
        if (diffDays < 7) return t('time.daysAgo', { count: diffDays });
        return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(d);
    };

    const handleLoadMore = async () => {
        if (isLoadingMore || !hasMore) return;
        setIsLoadingMore(true);
        await fetchNotifications({
            limit: PAGE_SIZE,
            offset: notifications.length,
            append: true,
        });
        setIsLoadingMore(false);
    };

    return (
        <div className="container max-w-4xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                    <Link
                        href="/dashboard"
                        className="p-2 hover:bg-muted rounded-lg transition-colors"
                        aria-label={pageT('backToDashboard')}
                    >
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold">{t('title')}</h1>
                        <p className="text-sm text-muted-foreground">
                            {unreadCount > 0
                                ? pageT('subtitleUnread', { count: unreadCount })
                                : pageT('subtitleAllCaughtUp')}
                        </p>
                    </div>
                </div>
                {unreadCount > 0 && (
                    <button
                        onClick={() => markAllAsRead()}
                        className="flex items-center gap-2 px-4 py-2 text-sm bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors"
                        aria-label={t('markAllAsRead')}
                    >
                        <CheckCheck size={16} />
                        {t('markAllAsRead')}
                    </button>
                )}
            </div>

            {/* Notification List */}
            <div className="space-y-2">
                {error && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                        <span>{t('error')}</span>
                        <button
                            onClick={() => fetchNotifications()}
                            className="text-destructive underline underline-offset-2"
                            aria-label={t('retry')}
                        >
                            {t('retry')}
                        </button>
                    </div>
                )}
                {loading && notifications.length === 0 ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                        <Bell size={48} className="mb-4 opacity-50" />
                        <p className="text-lg font-medium">{pageT('emptyTitle')}</p>
                        <p className="text-sm">{pageT('emptySubtitle')}</p>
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
                                    void markAsRead(notification.id);
                                }
                                if (notification.actionUrl) {
                                    router.push(notification.actionUrl);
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
                                                    aria-label={t('actionLabel')}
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
                                                aria-label={t('dismissLabel')}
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
            {notifications.length > 0 && hasMore && (
                <div className="flex justify-center pt-6">
                    <button
                        onClick={handleLoadMore}
                        className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={isLoadingMore || loading}
                        aria-label={pageT('loadMore')}
                    >
                        {isLoadingMore ? pageT('loadingMore') : pageT('loadMore')}
                    </button>
                </div>
            )}
        </div>
    );
}
