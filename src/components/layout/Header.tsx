'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui';
import { CreditsButton } from '@/components/billing/CreditsButton';
import { NotificationCenter } from '@/components/notifications/NotificationCenter';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Sparkles, Sun, Moon, LogOut, Settings, User, Menu, X, ChevronRight, CreditCard, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

const navLinkKeys = ['dashboard', 'projects', 'pricing', 'contact'] as const;

export function Header() {
    const pathname = usePathname();
    const { data: session, status } = useSession();
    const { theme, setTheme } = useTheme();
    const [scrolled, setScrolled] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const t = useTranslations('nav');
    const tHeader = useTranslations('header');


    // Handle mounting - use microtask to avoid synchronous setState cascade
    useEffect(() => {
        queueMicrotask(() => setMounted(true));
    }, []);

    // Separate scroll listener effect
    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 20);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Close mobile menu on route change
    // Use queueMicrotask to avoid synchronous setState cascade
    useEffect(() => {
        queueMicrotask(() => setMobileMenuOpen(false));
    }, [pathname]);

    const toggleTheme = () => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    };

    const isActive = (href: string) => pathname.startsWith(href);

    if (!mounted) return null;
    if (pathname.startsWith('/read')) return null;

    return (
        <>
            <header
                className={cn(
                    "sticky top-0 z-50 w-full border-b border-transparent transition-all duration-500",
                    scrolled || mobileMenuOpen
                        ? "bg-background/80 backdrop-blur-xl border-border/50 shadow-sm supports-[backdrop-filter]:bg-background/60"
                        : "bg-transparent"
                )}
            >
                <div className="container flex h-16 items-center justify-between px-4 md:px-6 max-w-7xl mx-auto">
                    {/* Logo */}
                    <Link href="/" className="flex items-center gap-3 group">
                        <div className="relative flex items-center justify-center w-10 h-10 bg-gradient-to-br from-primary to-cyan-500 rounded-xl text-white shadow-lg shadow-primary/20 transition-transform group-hover:scale-105 group-hover:rotate-3">
                            <Sparkles size={20} fill="currentColor" className="animate-pulse" />
                            <div className="absolute inset-0 bg-white/20 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70 group-hover:to-primary transition-all duration-300">
                            MangaLab
                        </span>
                    </Link>

                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-2">
                        {navLinkKeys.map((key) => {
                            const href = `/${key}`;
                            return (
                                <Link
                                    key={key}
                                    href={href}
                                    className={cn(
                                        "relative px-4 py-2 text-sm font-medium transition-colors rounded-full hover:text-foreground",
                                        isActive(href) ? "text-foreground" : "text-muted-foreground"
                                    )}
                                >
                                    {t(key)}
                                    {isActive(href) && (
                                        <motion.div
                                            layoutId="navbar-indicator"
                                            className="absolute inset-0 bg-primary/10 rounded-full -z-10"
                                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                        />
                                    )}
                                </Link>
                            );
                        })}
                    </nav>

                    {/* Actions */}
                    <div className="flex items-center gap-3">
                        {/* Global Search */}
                        <GlobalSearch />

                        {/* Language Switcher */}
                        <div className="hidden md:block">
                            <LanguageSwitcher />
                        </div>

                        <button
                            onClick={toggleTheme}
                            className="hidden md:flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/50 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground hover:border-primary/50"
                            aria-label={tHeader('toggleTheme')}
                        >
                            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                        </button>

                        {/* Mobile Menu Toggle */}
                        <button
                            className="md:hidden flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background/50"
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        >
                            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                        </button>

                        {/* Desktop Auth */}
                        <div className="hidden md:flex items-center gap-4">
                            {status === 'loading' ? (
                                <div className="h-9 w-9 rounded-full bg-muted animate-pulse" />
                            ) : session ? (
                                <div className="flex items-center gap-4">
                                    <CreditsButton credits={session.user.credits} isUnlimited={session.user.isUnlimited} />
                                    <NotificationCenter />
                                    <div className="relative group perspective-[1000px]">
                                        <button className="flex h-9 w-9 items-center justify-center rounded-full overflow-hidden border-2 border-border transition-all hover:border-primary hover:shadow-[0_0_15px_rgba(124,58,237,0.3)]">
                                            {session.user.image ? (
                                                <img
                                                    src={session.user.image}
                                                    alt={session.user.name || 'User'}
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="flex w-full h-full items-center justify-center bg-gradient-to-br from-primary to-secondary text-white font-bold text-sm">
                                                    {session.user.name?.charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                        </button>

                                        {/* Dropdown Menu */}
                                        <div className="absolute right-0 top-full mt-3 w-60 p-2 rounded-2xl bg-card/95 backdrop-blur-2xl border border-border/50 shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 transform translate-y-2 group-hover:translate-y-0 origin-top-right">
                                            <div className="px-4 py-3 border-b border-border/50 mb-2">
                                                <p className="font-semibold text-sm truncate text-foreground">{session.user.name}</p>
                                                <p className="text-xs text-muted-foreground truncate">{session.user.email}</p>
                                            </div>

                                            <Link href="/profile" className="flex items-center gap-3 px-3 py-2.5 text-sm text-foreground/80 rounded-xl hover:bg-muted/50 hover:text-foreground transition-all group/item">
                                                <User size={16} className="text-muted-foreground group-hover/item:text-primary transition-colors" />
                                                {t('profile')}
                                            </Link>
                                            <Link href="/characters" className="flex items-center gap-3 px-3 py-2.5 text-sm text-foreground/80 rounded-xl hover:bg-muted/50 hover:text-foreground transition-all group/item">
                                                <Users size={16} className="text-muted-foreground group-hover/item:text-primary transition-colors" />
                                                {t('characters')}
                                            </Link>
                                            <Link href="/settings" className="flex items-center gap-3 px-3 py-2.5 text-sm text-foreground/80 rounded-xl hover:bg-muted/50 hover:text-foreground transition-all group/item">
                                                <Settings size={16} className="text-muted-foreground group-hover/item:text-primary transition-colors" />
                                                {t('settings')}
                                            </Link>
                                            <Link href="/billing" className="flex items-center gap-3 px-3 py-2.5 text-sm text-foreground/80 rounded-xl hover:bg-muted/50 hover:text-foreground transition-all group/item">
                                                <CreditCard size={16} className="text-muted-foreground group-hover/item:text-primary transition-colors" />
                                                {t('billing')}
                                            </Link>
                                            <button
                                                onClick={() => signOut({ callbackUrl: '/' })}
                                                className="flex w-full items-center gap-3 px-3 py-2.5 text-sm text-red-500 rounded-xl hover:bg-red-500/10 hover:text-red-500 transition-all mt-1"
                                            >
                                                <LogOut size={16} /> {t('signOut')}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center gap-3">
                                    <Link href="/login">
                                        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">{t('logIn')}</Button>
                                    </Link>
                                    <Link href="/register">
                                        <Button variant="cosmic" size="sm" className="shadow-lg shadow-primary/20">{t('getStarted')}</Button>
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* Mobile Menu Overlay */}
            <AnimatePresence>
                {mobileMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ duration: 0.2 }}
                        className="fixed inset-0 z-40 bg-background/95 backdrop-blur-3xl pt-24 px-6 md:hidden flex flex-col gap-8 overflow-y-auto"
                    >
                        <nav className="flex flex-col gap-2">
                            {navLinkKeys.map((key, i) => {
                                const href = `/${key}`;
                                return (
                                    <Link
                                        key={key}
                                        href={href}
                                        onClick={() => setMobileMenuOpen(false)}
                                    >
                                        <motion.div
                                            initial={{ opacity: 0, x: -20 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            transition={{ delay: i * 0.1 }}
                                            className={cn(
                                                "flex items-center justify-between p-4 rounded-xl border transition-all",
                                                isActive(href)
                                                    ? "bg-primary/10 border-primary/30 text-primary"
                                                    : "bg-muted/50 border-border text-muted-foreground"
                                            )}
                                        >
                                            <span className="text-lg font-medium">{t(key)}</span>
                                            <ChevronRight size={16} className={isActive(href) ? "opacity-100" : "opacity-0"} />
                                        </motion.div>
                                    </Link>
                                );
                            })}
                        </nav>

                        <div className="border-t border-border/50 pt-8 space-y-6">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium text-muted-foreground">{tHeader('theme')}</span>
                                <button
                                    onClick={toggleTheme}
                                    className="flex items-center gap-2 px-4 py-2 rounded-full border border-border bg-input text-foreground"
                                >
                                    {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                                    <span className="text-sm">{theme === 'dark' ? tHeader('lightMode') : tHeader('darkMode')}</span>
                                </button>
                            </div>

                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium text-muted-foreground">{tHeader('language')}</span>
                                <LanguageSwitcher />
                            </div>

                            {session ? (
                                <div className="space-y-4">
                                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-card border border-border">
                                        <div className="h-10 w-10 rounded-full bg-muted overflow-hidden">
                                            {session.user.image ? (
                                                <img src={session.user.image} alt={`${session.user.name}'s profile picture`} />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center bg-muted text-muted-foreground font-bold">
                                                    {session.user.name?.charAt(0)}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <p className="font-bold text-foreground">{session.user.name}</p>
                                            <p className="text-xs text-muted-foreground">{session.user.email}</p>
                                        </div>
                                        <div className="ml-auto flex items-center gap-1.5 px-2 py-1 rounded-md bg-secondary/10 text-secondary text-xs font-bold border border-secondary/20">
                                            ⚡ {session.user.isUnlimited ? '∞' : session.user.credits}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => signOut()}
                                        className="w-full flex items-center justify-center gap-2 p-4 rounded-xl bg-red-500/10 text-red-500 font-medium border border-red-500/20"
                                    >
                                        <LogOut size={18} /> {t('signOut')}
                                    </button>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-4">
                                    <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                                        <Button variant="secondary" className="w-full" size="lg">{t('logIn')}</Button>
                                    </Link>
                                    <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                                        <Button variant="cosmic" className="w-full" size="lg">{t('getStarted')}</Button>
                                    </Link>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
