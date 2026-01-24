'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { locales, localeNames, localeFlags, type Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

const LOCALE_COOKIE_NAME = 'mangalab_locale';

export function LanguageSwitcher() {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [currentLocale, setCurrentLocale] = useState<Locale>(() => {
        if (typeof document === 'undefined') return 'en';
        const savedLocale = document.cookie
            .split('; ')
            .find(row => row.startsWith(`${LOCALE_COOKIE_NAME}=`))
            ?.split('=')[1] as Locale | undefined;
        if (savedLocale && locales.includes(savedLocale)) {
            return savedLocale;
        }
        return 'en';
    });
    const dropdownRef = useRef<HTMLDivElement>(null);
    const pendingRefreshRef = useRef(false);

    // Persist locale to cookie and refresh after user change
    useEffect(() => {
        document.cookie = `${LOCALE_COOKIE_NAME}=${currentLocale}; path=/; max-age=${60 * 60 * 24 * 365}`;
        if (pendingRefreshRef.current) {
            pendingRefreshRef.current = false;
            router.refresh();
        }
    }, [currentLocale, router]);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLocaleChange = (locale: Locale) => {
        pendingRefreshRef.current = true;
        setCurrentLocale(locale);
        setIsOpen(false);
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    "flex items-center gap-1.5 h-9 px-2.5 rounded-full border transition-all",
                    "border-border bg-background/50 text-muted-foreground",
                    "hover:bg-accent hover:text-foreground hover:border-primary/50",
                    isOpen && "bg-accent border-primary/50 text-foreground"
                )}
                aria-label="Change language"
            >
                <Globe size={16} />
                <span className="text-sm font-medium hidden sm:inline">
                    {localeFlags[currentLocale]}
                </span>
                <ChevronDown
                    size={14}
                    className={cn("transition-transform", isOpen && "rotate-180")}
                />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-44 p-1.5 rounded-xl bg-card/95 backdrop-blur-xl border border-border/50 shadow-xl z-50"
                    >
                        {locales.map((locale) => (
                            <button
                                key={locale}
                                onClick={() => handleLocaleChange(locale)}
                                className={cn(
                                    "w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors",
                                    currentLocale === locale
                                        ? "bg-primary/10 text-primary"
                                        : "text-foreground/80 hover:bg-muted/50 hover:text-foreground"
                                )}
                            >
                                <span className="text-lg">{localeFlags[locale]}</span>
                                <span className="flex-1 text-left">{localeNames[locale]}</span>
                                {currentLocale === locale && (
                                    <Check size={14} className="text-primary" />
                                )}
                            </button>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default LanguageSwitcher;
