'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Clock, Palette, Infinity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useLocale, useTranslations } from 'next-intl';

const logger = createLogger('credits-button');

interface LastUsage {
    action: string;
    credits: number;
    createdAt: string;
    projectName?: string | null;
}

interface CreditsButtonProps {
    credits: number;
    isUnlimited?: boolean;
    className?: string;
}

export function CreditsButton({ credits, isUnlimited = false, className }: CreditsButtonProps) {
    const t = useTranslations('credits');
    const locale = useLocale();
    const [isHovered, setIsHovered] = useState(false);
    const [lastUsage, setLastUsage] = useState<LastUsage | null>(null);
    const [liveCredits, setLiveCredits] = useState(credits);
    const [liveUnlimited, setLiveUnlimited] = useState(isUnlimited);
    const [prevProps, setPrevProps] = useState({ credits, isUnlimited });
    const [hoverSupported, setHoverSupported] = useState(true);
    const tooltipId = useId();
    const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const billingAbortRef = useRef<AbortController | null>(null);

    // Sync props to state during render (React 19 recommended pattern over useEffect for sync)
    if (credits !== prevProps.credits || isUnlimited !== prevProps.isUnlimited) {
        setPrevProps({ credits, isUnlimited });
        setLiveCredits(credits);
        setLiveUnlimited(isUnlimited);
    }

    // Check if unlimited (explicit flag)
    // Negative credits now strictly indicate debt/error, not unlimited status
    const isUnlimitedUser = liveUnlimited;
    const isDebt = liveCredits < 0;
    const displayCredits = isUnlimitedUser ? '∞' : liveCredits;

    if (isDebt && !isUnlimitedUser) {
        logger.warn('Negative credit balance detected', { credits });
    }

    // Fetch latest billing to avoid session cache delays
    useEffect(() => {
        let cancelled = false;
        const fetchBilling = async () => {
            if (billingAbortRef.current) {
                billingAbortRef.current.abort();
            }
            const controller = new AbortController();
            billingAbortRef.current = controller;

            try {
                const res = await fetch('/api/user/billing', {
                    cache: 'no-store',
                    credentials: 'include',
                    signal: controller.signal,
                });
                if (!res.ok) return;
                const contentType = res.headers.get('content-type') || '';
                if (!contentType.includes('application/json')) {
                    logger.warn('Unexpected billing response type', {
                        status: res.status,
                        contentType,
                    });
                    return;
                }
                const data = await res.json();
                if (!cancelled) {
                    setLiveCredits(data.credits);
                    setLiveUnlimited(data.isUnlimited);
                }
            } catch (error) {
                if (controller.signal.aborted) return;
                const message = error instanceof Error ? error.message : String(error);
                logger.error('Failed to refresh credits badge', message);
            }
        };

        fetchBilling(); // initial

        // Short polling loop to close the gap right after purchases (stops after ~30s or when values change)
        const start = Date.now();
        const poll = setInterval(() => {
            const elapsed = Date.now() - start;
            if (elapsed > 30_000) {
                clearInterval(poll);
                return;
            }
            fetchBilling();
        }, 4000);

        const onFocus = () => fetchBilling();
        window.addEventListener('focus', onFocus);
        return () => {
            cancelled = true;
            window.removeEventListener('focus', onFocus);
            clearInterval(poll);
            if (billingAbortRef.current) {
                billingAbortRef.current.abort();
            }
        };
    }, []);

    // Fetch last usage
    useEffect(() => {
        const fetchLastUsage = async () => {
            try {
                const res = await fetch('/api/user/credits/last-usage', { cache: 'no-store' });
                if (res.ok) {
                    const data = await res.json();
                    setLastUsage(data.lastUsage ?? null);
                }
            } catch (error) {
                logger.error('Failed to fetch last usage', error);
            }
        };
        fetchLastUsage();
    }, []);

    // Detect hover support for mobile-friendly tooltip behavior
    useEffect(() => {
        const mediaQuery = window.matchMedia('(hover: hover)');
        const updateHoverSupport = () => setHoverSupported(mediaQuery.matches);
        updateHoverSupport();

        if (typeof mediaQuery.addEventListener === 'function') {
            mediaQuery.addEventListener('change', updateHoverSupport);
            return () => mediaQuery.removeEventListener('change', updateHoverSupport);
        }

        if (typeof mediaQuery.addListener === 'function') {
            mediaQuery.addListener(updateHoverSupport);
            return () => mediaQuery.removeListener(updateHoverSupport);
        }

        return undefined;
    }, []);

    useEffect(() => {
        return () => {
            if (closeTimeoutRef.current) {
                clearTimeout(closeTimeoutRef.current);
            }
        };
    }, []);

    // Format date
    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return t('time.justNow');
        if (diffMins < 60) return t('time.minutesAgo', { count: diffMins });
        if (diffHours < 24) return t('time.hoursAgo', { count: diffHours });
        if (diffDays < 7) return t('time.daysAgo', { count: diffDays });
        return date.toLocaleDateString();
    };

    const actionKey = lastUsage?.action && t.has(`actions.${lastUsage.action}`)
        ? lastUsage.action
        : 'process_project';
    const actionLabel = lastUsage ? t(`actions.${actionKey}`) : '';
    const balanceLabel = isUnlimitedUser
        ? t('aria.balanceUnlimited')
        : t('aria.balance', { credits: new Intl.NumberFormat(locale).format(liveCredits) });
    const usageLabel = lastUsage
        ? t('aria.lastUsage', { action: actionLabel, count: lastUsage.credits, time: formatDate(lastUsage.createdAt) })
        : t('aria.noUsage');
    const ariaLabel = `${balanceLabel} ${usageLabel} ${t('aria.linkHint')}`.trim();

    const handleKeyDown = (event: KeyboardEvent<HTMLAnchorElement>) => {
        if (event.key === 'Escape') {
            setIsHovered(false);
        }
    };

    const handleTouchClick = (event: MouseEvent<HTMLAnchorElement>) => {
        if (hoverSupported || !lastUsage) return;
        if (!isHovered) {
            event.preventDefault();
            setIsHovered(true);
            if (closeTimeoutRef.current) {
                clearTimeout(closeTimeoutRef.current);
            }
            closeTimeoutRef.current = setTimeout(() => {
                setIsHovered(false);
            }, 2500);
        }
    };

    return (
        <div className="relative">
            {/* Credits Button - Links to history page */}
            <Link
                href="/credits"
                onMouseEnter={() => hoverSupported && lastUsage && setIsHovered(true)}
                onMouseLeave={() => hoverSupported && setIsHovered(false)}
                onFocus={() => lastUsage && setIsHovered(true)}
                onBlur={() => setIsHovered(false)}
                onKeyDown={handleKeyDown}
                onClick={handleTouchClick}
                className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200",
                    isUnlimitedUser
                        ? "bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-400 border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                        : isDebt
                            ? "bg-red-500/10 text-red-500 border-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.15)]"
                            : "bg-secondary/10 text-secondary border-secondary/20 shadow-[0_0_10px_rgba(6,182,212,0.15)]",
                    "hover:scale-105 hover:shadow-lg cursor-pointer",
                    className
                )}
                aria-label={ariaLabel}
                aria-describedby={lastUsage ? tooltipId : undefined}
            >
                {isUnlimitedUser ? (
                    <Infinity size={14} className="text-amber-400" />
                ) : (
                    <Zap size={14} />
                )}
                <span>{displayCredits}</span>
            </Link>

            {/* Hover Tooltip - Last Usage */}
            <AnimatePresence>
                {isHovered && lastUsage && (
                    <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 5 }}
                        id={tooltipId}
                        className="absolute top-full mt-2 right-0 w-56 p-3 bg-card/95 backdrop-blur-xl border border-border rounded-xl shadow-xl z-50 pointer-events-none"
                    >
                        <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">
                            {t('lastUsage')}
                        </div>
                        <div className="flex items-center gap-2">
                            <Palette size={14} className="text-primary" />
                            <span className="text-sm text-foreground font-medium">
                                {t(`actions.${lastUsage.action}`)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                                <Clock size={10} />
                                {formatDate(lastUsage.createdAt)}
                            </span>
                            <span className="text-secondary font-semibold">{t('usage', { count: lastUsage.credits })}</span>
                        </div>
                        <div className="text-[10px] text-primary mt-2 pt-2 border-t border-border">
                            {hoverSupported ? t('viewHistory') : t('viewHistoryTap')}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
