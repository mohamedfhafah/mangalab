'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Check, CheckCheck, X, ExternalLink, Zap, Package, AlertCircle, Download, Gift } from 'lucide-react';
import { useNotifications } from '@/providers/NotificationProvider';
import { Notification } from '@prisma/client';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';

export function NotificationCenter() {
    const { notifications, unreadCount, loading, error, fetchNotifications, markAsRead, markAllAsRead, dismiss } = useNotifications();
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const t = useTranslations('notifications');
    const locale = useLocale();
    const router = useRouter();

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleNotificationClick = async (notification: Notification) => {
        if (!notification.read) {
            void markAsRead(notification.id);
        }
        if (notification.actionUrl) {
            setIsOpen(false);
            router.push(notification.actionUrl);
        }
    };

    const getNotificationIcon = (type: string) => {
        switch (type) {
            case 'PROCESSING_COMPLETED':
                return <Check size={16} className="text-green-400" />;
            case 'PROCESSING_STARTED':
            case 'PROCESSING_PROGRESS':
                return <Package size={16} className="text-blue-400 animate-pulse" />;
            case 'PROCESSING_FAILED':
                return <X size={16} className="text-red-400" />;
            case 'CREDITS_LOW':
            case 'CREDITS_HALF_USED':
                return <AlertCircle size={16} className="text-yellow-400" />;
            case 'CREDITS_DEPLETED':
                return <AlertCircle size={16} className="text-red-400" />;
            case 'CREDITS_ADDED':
                return <Zap size={16} className="text-green-400" />;
            case 'DOWNLOAD_READY':
                return <Download size={16} className="text-blue-400" />;
            case 'WELCOME':
            case 'ANNOUNCEMENT':
                return <Gift size={16} className="text-purple-400" />;
            default:
                return <Bell size={16} className="text-muted-foreground" />;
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

    return (
        <div className="relative" ref={dropdownRef}>
            {/* Bell Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="relative p-2 rounded-lg hover:bg-muted/50 transition-colors"
                aria-label={t('title')}
            >
                <Bell size={20} className="text-muted-foreground" />

                {/* Unread Badge */}
                <AnimatePresence>
                    {unreadCount > 0 && (
                        <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0 }}
                            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-primary text-primary-foreground text-[10px] font-bold rounded-full"
                        >
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </motion.span>
                    )}
                </AnimatePresence>
            </button>

            {/* Dropdown Panel */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-80 md:w-96 bg-card border border-border rounded-xl shadow-2xl overflow-hidden z-50"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                            <h3 className="font-semibold text-sm">{t('title')}</h3>
                            {unreadCount > 0 && (
                                <button
                                    onClick={() => markAllAsRead()}
                                    className="text-xs text-primary hover:text-primary/80 flex items-center gap-1"
                                    aria-label={t('markAllAsRead')}
                                >
                                    <CheckCheck size={14} />
                                    {t('markAllAsRead')}
                                </button>
                            )}
                        </div>

                        {/* Notification List */}
                        <div className="max-h-[400px] overflow-y-auto">
                            {error && (
                                <div className="flex items-center justify-between gap-2 px-4 py-2 text-xs text-destructive border-b border-border bg-destructive/10">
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
                            {loading ? (
                                <div className="flex items-center justify-center py-8">
                                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                </div>
                            ) : notifications.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                                    <Bell size={32} className="mb-2 opacity-50" />
                                    <p className="text-sm">{t('noNotifications')}</p>
                                </div>
                            ) : (
                                notifications.map((notification) => (
                                    <div
                                        key={notification.id}
                                        className={cn(
                                            "relative group px-4 py-3 border-b border-border/50 hover:bg-muted/30 transition-colors cursor-pointer",
                                            !notification.read && "bg-primary/5"
                                        )}
                                        onClick={() => handleNotificationClick(notification)}
                                    >
                                        {/* Unread indicator */}
                                        {!notification.read && (
                                            <div className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-primary rounded-full" />
                                        )}

                                        <div className="flex gap-3">
                                            {/* Icon */}
                                            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                                                {getNotificationIcon(notification.type)}
                                            </div>

                                            {/* Content */}
                                            <div className="flex-1 min-w-0">
                                                <p className={cn(
                                                    "text-sm",
                                                    !notification.read ? "font-semibold" : "font-medium"
                                                )}>
                                                    {notification.title}
                                                </p>
                                                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                                    {notification.message}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground/60 mt-1">
                                                    {formatTime(notification.createdAt)}
                                                </p>
                                            </div>

                                            {/* Actions */}
                                            <div className="flex-shrink-0 flex items-start gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                {notification.actionUrl && (
                                                    <Link
                                                        href={notification.actionUrl}
                                                        onClick={(e) => e.stopPropagation()}
                                                        className="p-1 hover:bg-muted rounded"
                                                        aria-label={t('actionLabel')}
                                                    >
                                                        <ExternalLink size={14} className="text-muted-foreground" />
                                                    </Link>
                                                )}
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        dismiss(notification.id);
                                                    }}
                                                    className="p-1 hover:bg-muted rounded"
                                                    aria-label={t('dismissLabel')}
                                                >
                                                    <X size={14} className="text-muted-foreground" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Footer */}
                        {notifications.length > 0 && (
                            <div className="px-4 py-2 border-t border-border bg-muted/30">
                                <Link
                                    href="/notifications"
                                    className="text-xs text-primary hover:text-primary/80 flex items-center justify-center gap-1"
                                    onClick={() => setIsOpen(false)}
                                >
                                    {t('viewAll')}
                                    <ExternalLink size={12} />
                                </Link>
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
