'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Clock, Palette, Infinity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/logger';
import { useTranslations } from 'next-intl';

const logger = createLogger('credits-button');

interface LastUsage {
    action: string;
    credits: number;
    createdAt: string;
}

interface CreditsButtonProps {
    credits: number;
    isUnlimited?: boolean;
    className?: string;
}

const actionLabels: Record<string, string> = {
    colorize: 'Colorization',
    translate: 'Translation',
    colorize_translate: 'Colorize + Translate',
    process: 'Page Processing',
    process_project: 'Project Processing',
};

export function CreditsButton({ credits, isUnlimited = false, className }: CreditsButtonProps) {
    const t = useTranslations('credits');
    const [isHovered, setIsHovered] = useState(false);
    const [lastUsage, setLastUsage] = useState<LastUsage | null>(null);
    const [liveCredits, setLiveCredits] = useState(credits);
    const [liveUnlimited, setLiveUnlimited] = useState(isUnlimited);
    const [prevProps, setPrevProps] = useState({ credits, isUnlimited });

    // Sync props to state during render (React 19 recommended pattern over useEffect for sync)
    if (credits !== prevProps.credits || isUnlimited !== prevProps.isUnlimited) {
        setPrevProps({ credits, isUnlimited });
        setLiveCredits(credits);
        setLiveUnlimited(isUnlimited);
    }

    // Check if unlimited (explicit flag)
    // Negative credits now strictly indicate debt/error, not unlimited status
    const isDebt = liveCredits < 0;
    const displayCredits = liveUnlimited ? '∞' : liveCredits;

    if (isDebt && !isUnlimited) {
        logger.warn('Negative credit balance detected', { credits });
    }

    // Fetch latest billing to avoid session cache delays
    useEffect(() => {
        let cancelled = false;
        const fetchBilling = async () => {
            try {
                const res = await fetch('/api/user/billing', { cache: 'no-store' });
                if (!res.ok) return;
                const data = await res.json();
                if (!cancelled) {
                    setLiveCredits(data.credits);
                    setLiveUnlimited(data.isUnlimited);
                }
            } catch (error) {
                logger.error('Failed to refresh credits badge', error);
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
        };
    }, []);

    // Fetch last usage
    useEffect(() => {
        const fetchLastUsage = async () => {
            try {
                const res = await fetch('/api/user/credits/history');
                if (res.ok) {
                    const data = await res.json();
                    if (data.projects?.length > 0) {
                        const lastProject = data.projects[0];
                        if (lastProject.creditsUsed > 0) {
                            setLastUsage({
                                action: lastProject.operations.includes('+') ? 'colorize_translate' :
                                    lastProject.operations.toLowerCase().includes('color') ? 'colorize' : 'translate',
                                credits: lastProject.creditsUsed,
                                createdAt: lastProject.updatedAt,
                            });
                        }
                    }
                }
            } catch (error) {
                logger.error('Failed to fetch last usage', error);
            }
        };
        fetchLastUsage();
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

    return (
        <div className="relative">
            {/* Credits Button - Links to history page */}
            <Link
                href="/credits"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200",
                    isUnlimited
                        ? "bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-400 border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                        : isDebt
                            ? "bg-red-500/10 text-red-500 border-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.15)]"
                            : "bg-secondary/10 text-secondary border-secondary/20 shadow-[0_0_10px_rgba(6,182,212,0.15)]",
                    "hover:scale-105 hover:shadow-lg cursor-pointer",
                    className
                )}
            >
                {isUnlimited ? (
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
                        className="absolute top-full mt-2 right-0 w-56 p-3 bg-card/95 backdrop-blur-xl border border-border rounded-xl shadow-xl z-50 pointer-events-none"
                    >
                        <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">
                            {t('lastUsage')}
                        </div>
                        <div className="flex items-center gap-2">
                            <Palette size={14} className="text-primary" />
                            <span className="text-sm text-foreground font-medium">
                                {t(`actions.${lastUsage.action}` as any)}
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
                            {t('viewHistory')}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
