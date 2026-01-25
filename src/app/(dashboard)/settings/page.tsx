'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { Button, Input, Card } from '@/components/ui';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useTheme } from 'next-themes';
import {
    User, Mail, CreditCard, Moon, Sun, Trash2, ShieldAlert, Check, AlertTriangle, Save,
    Languages, Image as ImageIcon, Palette, Bell, LayoutGrid, Zap, Lock, Eye, EyeOff, Activity,
    Monitor, LogOut, RefreshCcw, BarChart3, ExternalLink, Info
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEFAULT_PREFERENCES, readPreferences, writePreferences, type UserPreferences } from '@/lib/preferences';
import { useCsrfToken } from '@/hooks/useCsrfToken';

const LANGUAGES = [
    { code: 'en', label: 'English', flag: '🇬🇧' },
    { code: 'fr', label: 'Français', flag: '🇫🇷' },
];

const TRANSLATION_LANGUAGES = [
    { code: 'EN', label: 'English', flag: '🇬🇧' },
    { code: 'FR', label: 'Français', flag: '🇫🇷' },
    { code: 'ES', label: 'Español', flag: '🇪🇸' },
    { code: 'DE', label: 'Deutsch', flag: '🇩🇪' },
    { code: 'JP', label: '日本語', flag: '🇯🇵' },
    { code: 'KR', label: '한국어', flag: '🇰🇷' },
    { code: 'ZH', label: '中文', flag: '🇨🇳' },
];

const LOCALE_COOKIE_NAME = 'mangalab_locale';

type SecuritySession = {
    id: string;
    createdAt: string;
    lastActiveAt: string;
    expiresAt: string;
    ipAddress: string | null;
    userAgent: string | null;
};

type SecurityInfo = {
    hasPassword: boolean;
    currentSessionId: string | null;
    sessions: SecuritySession[];
};

type BillingSummary = {
    stripeCustomerId: string | null;
};

type CreditsUsageSummary = {
    days: number;
    totalUsed: number;
};

function ToggleSwitch({ checked, onChange, label, description }: {
    checked: boolean;
    onChange: (v: boolean) => void;
    label: string;
    description?: string;
}) {
    return (
        <div className="flex items-center justify-between py-3">
            <div>
                <div className="font-medium text-sm">{label}</div>
                {description && <div className="text-xs text-muted-foreground">{description}</div>}
            </div>
            <button
                type="button"
                onClick={() => onChange(!checked)}
                className={cn(
                    "relative w-12 h-6 rounded-full transition-colors border",
                    checked ? "bg-primary border-primary/50" : "bg-muted border-border/60"
                )}
            >
                <div className={cn(
                    "absolute top-1 w-4 h-4 rounded-full bg-background shadow-sm transition-transform",
                    checked ? "translate-x-7" : "translate-x-1"
                )} />
            </button>
        </div>
    );
}

function SelectOption({ value, options, onChange, label }: {
    value: string;
    options: { code: string; label: string; flag?: string; desc?: string }[];
    onChange: (v: string) => void;
    label: string;
}) {
    return (
        <div className="py-3">
            <label className="block text-sm font-medium mb-2">{label}</label>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-full bg-background border border-border/60 text-foreground rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/40 focus:border-transparent shadow-sm"
            >
                {options.map(opt => (
                    <option key={opt.code} value={opt.code}>
                        {opt.flag && `${opt.flag} `}{opt.label}{opt.desc && ` — ${opt.desc}`}
                    </option>
                ))}
            </select>
        </div>
    );
}

function PasswordInput({ label, value, onChange, placeholder, error }: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    error?: string;
}) {
    const [showPassword, setShowPassword] = useState(false);
    return (
        <div className="space-y-1">
            <label className="block text-sm font-medium">{label}</label>
            <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                    type={showPassword ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    className={cn(
                        "w-full bg-background border rounded-lg pl-10 pr-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:ring-2 focus:ring-primary/40 focus:border-transparent shadow-sm",
                        error ? "border-red-500/70" : "border-border/60"
                    )}
                />
                <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
        </div>
    );
}

export default function SettingsPage() {
    const { data: session, status, update } = useSession();
    const { theme, setTheme } = useTheme();
    const router = useRouter();
    const t = useTranslations('settings');
    const locale = useLocale();
    const { token: csrfToken } = useCsrfToken();
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [mounted, setMounted] = useState(false);
    const isAdmin = session?.user?.isAdmin === true;
    const resolutionOptions = [
        { code: 'SD', label: t('preferences.resolutionOptions.sd.label'), desc: t('preferences.resolutionOptions.sd.desc') },
        { code: 'HD', label: t('preferences.resolutionOptions.hd.label'), desc: t('preferences.resolutionOptions.hd.desc') },
        { code: 'HD_PLUS', label: t('preferences.resolutionOptions.hdPlus.label'), desc: t('preferences.resolutionOptions.hdPlus.desc') },
        { code: 'FOUR_K', label: t('preferences.resolutionOptions.fourK.label'), desc: t('preferences.resolutionOptions.fourK.desc') },
    ];

    const [formData, setFormData] = useState({
        name: '',
        email: '',
    });

    // Password change state
    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordMessage, setPasswordMessage] = useState({ type: '', text: '' });

    const [securityInfo, setSecurityInfo] = useState<SecurityInfo | null>(null);
    const [securityLoading, setSecurityLoading] = useState(true);
    const [securityMessage, setSecurityMessage] = useState({ type: '', text: '' });
    const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState('');
    const [billingInfo, setBillingInfo] = useState<BillingSummary | null>(null);
    const [billingLoading, setBillingLoading] = useState(false);
    const [portalLoading, setPortalLoading] = useState(false);
    const [portalError, setPortalError] = useState('');
    const [usageSummary, setUsageSummary] = useState<CreditsUsageSummary | null>(null);
    const [usageLoading, setUsageLoading] = useState(false);

    // User Preferences (localStorage)
    const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);

    useEffect(() => {
        setMounted(true);
        // Load preferences from localStorage
        if (typeof window !== 'undefined') {
            const stored = readPreferences(localStorage);
            const cookieLocale = document.cookie
                .split('; ')
                .find(row => row.startsWith(`${LOCALE_COOKIE_NAME}=`))
                ?.split('=')[1];
            const hasCookieLocale = cookieLocale && LANGUAGES.some(lang => lang.code === cookieLocale);
            const next = hasCookieLocale ? { ...stored, language: cookieLocale } : stored;
            writePreferences(localStorage, next);
            setPreferences(next);
        }
    }, []);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        }
    }, [status, router]);

    useEffect(() => {
        if (session?.user) {
            setFormData({
                name: session.user.name || '',
                email: session.user.email || '',
            });
        }
    }, [session]);

    const dateFormatter = useMemo(() => new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }), [locale]);

    const formatDateTime = (value?: string | null) => {
        if (!value) return t('security.sessionUnknown');
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return t('security.sessionUnknown');
        return dateFormatter.format(date);
    };

    const canChangePassword = securityInfo?.hasPassword ?? session?.user?.hasPassword ?? true;
    const currentSessionId = securityInfo?.currentSessionId ?? session?.user?.sessionId ?? null;
    const activeSessions = securityInfo?.sessions ?? [];

    const persistPreferences = (next: UserPreferences) => {
        if (typeof window === 'undefined') return;
        writePreferences(localStorage, next);
    };

    const updatePreference = (key: keyof UserPreferences, value: string | boolean) => {
        setPreferences(prev => {
            const next = { ...prev, [key]: value };
            persistPreferences(next);
            return next;
        });
    };

    const applyLocalePreference = (locale: string) => {
        if (typeof window !== 'undefined') {
            document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}`;
        }
        router.refresh();
    };

    const handleLanguageChange = (locale: string) => {
        setPreferences(prev => {
            const next = { ...prev, language: locale };
            persistPreferences(next);
            return next;
        });
        applyLocalePreference(locale);
    };

    const handleResetPreferences = () => {
        setPreferences(DEFAULT_PREFERENCES);
        persistPreferences(DEFAULT_PREFERENCES);
        applyLocalePreference(DEFAULT_PREFERENCES.language);
    };

    const fetchSecurityInfo = useCallback(async () => {
        setSecurityLoading(true);
        setSecurityMessage({ type: '', text: '' });

        try {
            const response = await fetch('/api/user/security');
            if (response.status === 401) {
                await signOut({ callbackUrl: '/login' });
                return;
            }

            const data = await response.json();
            if (!response.ok) {
                setSecurityMessage({ type: 'error', text: data.error || t('security.sessionsError') });
                return;
            }

            setSecurityInfo(data);
        } catch (error) {
            console.error('Failed to load security info', error);
            setSecurityMessage({ type: 'error', text: t('security.sessionsError') });
        } finally {
            setSecurityLoading(false);
        }
    }, [t]);

    useEffect(() => {
        if (status === 'authenticated') {
            fetchSecurityInfo();
        }
    }, [fetchSecurityInfo, status]);

    useEffect(() => {
        if (status !== 'authenticated') return;
        let cancelled = false;

        const fetchBilling = async () => {
            setBillingLoading(true);
            try {
                const response = await fetch('/api/user/billing', { cache: 'no-store' });
                if (!response.ok) {
                    if (!cancelled) setBillingInfo(null);
                    return;
                }
                const data = await response.json();
                if (!cancelled) {
                    setBillingInfo({ stripeCustomerId: data.stripeCustomerId ?? null });
                }
            } catch (error) {
                console.error('Failed to load billing info', error);
                if (!cancelled) setBillingInfo(null);
            } finally {
                if (!cancelled) setBillingLoading(false);
            }
        };

        const fetchUsage = async () => {
            setUsageLoading(true);
            try {
                const response = await fetch('/api/user/credits/usage?days=30', { cache: 'no-store' });
                if (!response.ok) {
                    if (!cancelled) setUsageSummary(null);
                    return;
                }
                const data = await response.json();
                if (!cancelled) {
                    setUsageSummary({
                        days: data.days ?? 30,
                        totalUsed: data.totalUsed ?? 0,
                    });
                }
            } catch (error) {
                console.error('Failed to load credit usage', error);
                if (!cancelled) setUsageSummary(null);
            } finally {
                if (!cancelled) setUsageLoading(false);
            }
        };

        fetchBilling();
        fetchUsage();

        return () => {
            cancelled = true;
        };
    }, [status]);

    const handleRevokeSession = useCallback(async (sessionId: string, isCurrent: boolean) => {
        setRevokingSessionId(sessionId);
        setSecurityMessage({ type: '', text: '' });

        try {
            const response = await fetch(`/api/user/sessions/${sessionId}`, { method: 'DELETE' });
            const data = await response.json();

            if (!response.ok) {
                setSecurityMessage({ type: 'error', text: data.error || t('security.sessionsRevokeError') });
                return;
            }

            setSecurityMessage({ type: 'success', text: t('security.sessionsRevokeSuccess') });

            if (isCurrent) {
                await signOut({ callbackUrl: '/login' });
                return;
            }

            await fetchSecurityInfo();
        } catch (error) {
            console.error('Failed to revoke session', error);
            setSecurityMessage({ type: 'error', text: t('security.sessionsRevokeError') });
        } finally {
            setRevokingSessionId(null);
        }
    }, [fetchSecurityInfo, t]);

    const handleDeleteAccount = useCallback(async () => {
        setDeleteLoading(true);
        setDeleteError('');

        try {
            if (!csrfToken) {
                setDeleteError(t('dangerZone.deleteError'));
                setShowDeleteModal(false);
                return;
            }

            const response = await fetch('/api/user/delete', {
                method: 'DELETE',
                headers: { 'X-CSRF-Token': csrfToken },
            });
            const data = await response.json();

            if (!response.ok) {
                setDeleteError(data.error || t('dangerZone.deleteError'));
                setShowDeleteModal(false);
                return;
            }

            await signOut({ callbackUrl: '/' });
        } catch (error) {
            console.error('Failed to delete account', error);
            setDeleteError(t('dangerZone.deleteError'));
            setShowDeleteModal(false);
        } finally {
            setDeleteLoading(false);
        }
    }, [t]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setMessage({ type: '', text: '' });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setMessage({ type: '', text: '' });

        try {
            if (!csrfToken) {
                setMessage({ type: 'error', text: t('profile.updateError') });
                setIsLoading(false);
                return;
            }

            const response = await fetch('/api/user/update', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({ name: formData.name }),
            });

            if (response.ok) {
                await update({ name: formData.name });
                setMessage({ type: 'success', text: t('profile.updateSuccess') });
            } else {
                setMessage({ type: 'error', text: t('profile.updateError') });
            }
        } catch {
            setMessage({ type: 'error', text: t('profile.updateError') });
        } finally {
            setIsLoading(false);
        }
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordMessage({ type: '', text: '' });

        // Validate
        if (passwordData.newPassword !== passwordData.confirmPassword) {
            setPasswordMessage({ type: 'error', text: t('security.passwordMismatch') });
            return;
        }
        if (passwordData.newPassword.length < 8) {
            setPasswordMessage({ type: 'error', text: t('security.passwordMinLength') });
            return;
        }

        setPasswordLoading(true);
        try {
            if (!csrfToken) {
                setPasswordMessage({ type: 'error', text: t('security.passwordError') });
                setPasswordLoading(false);
                return;
            }

            const response = await fetch('/api/user/change-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({
                    currentPassword: passwordData.currentPassword,
                    newPassword: passwordData.newPassword,
                }),
            });

            const data = await response.json();

            if (response.ok) {
                setPasswordMessage({ type: 'success', text: t('security.passwordSuccess') });
                setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
            } else {
                setPasswordMessage({ type: 'error', text: data.error || t('security.passwordError') });
            }
        } catch {
            setPasswordMessage({ type: 'error', text: t('security.passwordError') });
        } finally {
            setPasswordLoading(false);
        }
    };

    const openBillingPortal = async () => {
        setPortalError('');
        setPortalLoading(true);

        try {
            const response = await fetch('/api/billing/portal', { method: 'POST' });
            const data = await response.json();
            if (data.url) {
                window.location.href = data.url;
                return;
            }
            setPortalError(data.error || t('subscription.portalError'));
        } catch (error) {
            console.error('Failed to open billing portal', error);
            setPortalError(t('subscription.portalError'));
        } finally {
            setPortalLoading(false);
        }
    };

    if (!mounted) return null;

    const creditTooltip = session?.user?.isUnlimited
        ? t('subscription.unlimitedTooltip')
        : t('subscription.creditRulesTooltip');
    const usageLabel = usageLoading
        ? t('subscription.usageLoading')
        : t('subscription.creditsUsedLast30', { count: usageSummary?.totalUsed ?? 0 });
    const canOpenPortal = Boolean(billingInfo?.stripeCustomerId);

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
            <div className="border-b border-border pb-6">
                <h1 className="text-3xl font-bold font-display">{t('title')}</h1>
                <p className="text-muted-foreground mt-2">{t('subtitle')}</p>
            </div>

            {/* Profile Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <User className="text-primary" size={20} />
                        {t('profile.title')}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        {t('profile.subtitle')}
                    </p>
                </div>

                <form method="post" onSubmit={handleSubmit} className="space-y-6 max-w-xl">
                    <input type="hidden" name="csrfToken" value={csrfToken ?? ''} />
                    {message.text && (
                        <div className={cn(
                            "p-4 rounded-lg flex items-center gap-3 text-sm font-medium",
                            message.type === 'success' ? "bg-green-500/10 text-green-400 border border-green-500/20" : "bg-red-500/10 text-red-400 border border-red-500/20"
                        )}>
                            {message.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                            {message.text}
                        </div>
                    )}

                    <Input
                        label={t('profile.displayName')}
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder={t('profile.displayName')}
                        icon={User}
                    />

                    <Input
                        label={t('profile.email')}
                        name="email"
                        value={formData.email}
                        disabled
                        hint={t('profile.emailHint')}
                        icon={Mail}
                        className="opacity-75"
                    />

                    <Button type="submit" variant="primary" isLoading={isLoading} icon={Save}>
                        {t('profile.saveChanges')}
                    </Button>
                </form>
            </Card>

            {/* Security Section - Password Change */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <Lock className="text-amber-400" size={20} />
                        {t('security.title')}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        {t('security.subtitle')}
                    </p>
                </div>

                {!canChangePassword ? (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
                        <div className="font-semibold">{t('security.oauthTitle')}</div>
                        <p className="text-amber-100/80 mt-1">{t('security.oauthBody')}</p>
                    </div>
                ) : (
                    <form method="post" onSubmit={handlePasswordChange} className="space-y-4 max-w-xl">
                        <input type="hidden" name="csrfToken" value={csrfToken ?? ''} />
                        {passwordMessage.text && (
                            <div className={cn(
                                "p-4 rounded-lg flex items-center gap-3 text-sm font-medium",
                                passwordMessage.type === 'success' ? "bg-green-500/10 text-green-400 border border-green-500/20" : "bg-red-500/10 text-red-400 border border-red-500/20"
                            )}>
                                {passwordMessage.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                                {passwordMessage.text}
                            </div>
                        )}

                        <PasswordInput
                            label={t('security.currentPassword')}
                            value={passwordData.currentPassword}
                            onChange={(v) => setPasswordData(prev => ({ ...prev, currentPassword: v }))}
                            placeholder={t('security.currentPasswordPlaceholder')}
                        />

                        <PasswordInput
                            label={t('security.newPassword')}
                            value={passwordData.newPassword}
                            onChange={(v) => setPasswordData(prev => ({ ...prev, newPassword: v }))}
                            placeholder={t('security.newPasswordPlaceholder')}
                        />

                        <PasswordInput
                            label={t('security.confirmPassword')}
                            value={passwordData.confirmPassword}
                            onChange={(v) => setPasswordData(prev => ({ ...prev, confirmPassword: v }))}
                            placeholder={t('security.confirmPasswordPlaceholder')}
                            error={passwordData.confirmPassword && passwordData.newPassword !== passwordData.confirmPassword ? t('security.passwordMismatch') : undefined}
                        />

                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={passwordLoading}
                            icon={Lock}
                            disabled={!passwordData.currentPassword || !passwordData.newPassword || !passwordData.confirmPassword}
                        >
                            {t('security.changePassword')}
                        </Button>
                    </form>
                )}

                <div className="pt-6 border-t border-border/60 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                            <h3 className="text-lg font-semibold flex items-center gap-2">
                                <Monitor size={18} className="text-primary" />
                                {t('security.sessionsTitle')}
                            </h3>
                            <p className="text-sm text-muted-foreground">{t('security.sessionsSubtitle')}</p>
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            icon={RefreshCcw}
                            onClick={fetchSecurityInfo}
                            disabled={securityLoading}
                        >
                            {t('security.sessionsRefresh')}
                        </Button>
                    </div>

                    {securityMessage.text && (
                        <div className={cn(
                            "p-3 rounded-lg flex items-center gap-3 text-sm font-medium",
                            securityMessage.type === 'success'
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                : "bg-red-500/10 text-red-400 border border-red-500/20"
                        )}>
                            {securityMessage.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                            {securityMessage.text}
                        </div>
                    )}

                    {securityLoading ? (
                        <div className="text-sm text-muted-foreground">{t('security.sessionsLoading')}</div>
                    ) : (
                        <div className="space-y-3">
                            {activeSessions.length === 0 ? (
                                <div className="text-sm text-muted-foreground">{t('security.sessionsEmpty')}</div>
                            ) : (
                                activeSessions.map((sessionItem) => {
                                    const isCurrent = currentSessionId === sessionItem.id;
                                    const deviceLabel = sessionItem.userAgent || t('security.sessionUnknown');
                                    const ipLabel = sessionItem.ipAddress || t('security.sessionUnknownIp');

                                    return (
                                        <div key={sessionItem.id} className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-4 bg-card/50 border border-border rounded-xl">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-medium text-foreground">{deviceLabel}</span>
                                                    {isCurrent && (
                                                        <span className="text-xs font-semibold uppercase tracking-wide px-2 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                                                            {t('security.sessionCurrent')}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                                                    <span>{t('security.sessionSignedIn', { date: formatDateTime(sessionItem.createdAt) })}</span>
                                                    <span>•</span>
                                                    <span>{t('security.sessionLastActive', { date: formatDateTime(sessionItem.lastActiveAt) })}</span>
                                                    <span>•</span>
                                                    <span>{t('security.sessionIp', { ip: ipLabel })}</span>
                                                </div>
                                            </div>
                                            <Button
                                                variant={isCurrent ? 'secondary' : 'ghost'}
                                                icon={isCurrent ? LogOut : Trash2}
                                                isLoading={revokingSessionId === sessionItem.id}
                                                onClick={() => handleRevokeSession(sessionItem.id, isCurrent)}
                                            >
                                                {isCurrent ? t('security.sessionSignOut') : t('security.sessionRevoke')}
                                            </Button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    )}
                </div>
            </Card>

            {/* Preferences Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <Palette className="text-purple-400" size={20} />
                        {t('preferences.title')}
                    </h2>
                    <Button variant="ghost" size="sm" onClick={handleResetPreferences}>
                        {t('preferences.reset')}
                    </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                    {t('preferences.subtitle')}
                </p>

                <div className="grid gap-6 md:grid-cols-2">
                    {/* Left Column */}
                    <div className="space-y-4 bg-card/50 border border-border rounded-xl p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                            <Languages size={16} />
                            {t('preferences.language')}
                        </div>

                        <SelectOption
                            label={t('preferences.interfaceLanguage')}
                            value={preferences.language}
                            options={LANGUAGES}
                            onChange={handleLanguageChange}
                        />

                        <SelectOption
                            label={t('preferences.defaultTranslation')}
                            value={preferences.defaultTranslation}
                            options={TRANSLATION_LANGUAGES}
                            onChange={(v) => updatePreference('defaultTranslation', v)}
                        />
                    </div>

                    {/* Right Column */}
                    <div className="space-y-4 bg-card/50 border border-border rounded-xl p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                            <ImageIcon size={16} />
                            {t('preferences.imageProcessing')}
                        </div>

                        <SelectOption
                            label={t('preferences.defaultResolution')}
                            value={preferences.defaultResolution}
                            options={resolutionOptions}
                            onChange={(v) => updatePreference('defaultResolution', v)}
                        />

                        <ToggleSwitch
                            checked={preferences.autoColorize}
                            onChange={(v) => updatePreference('autoColorize', v)}
                            label={t('preferences.autoColorize')}
                            description={t('preferences.autoColorizeDesc')}
                        />
                    </div>
                </div>

                {/* Bottom Row - Full Width */}
                <div className="grid gap-4 md:grid-cols-2">
                    <div className="bg-card/50 border border-border rounded-xl p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-2">
                            <Bell size={16} />
                            {t('preferences.notifications')}
                        </div>
                        <ToggleSwitch
                            checked={preferences.notificationSound}
                            onChange={(v) => updatePreference('notificationSound', v)}
                            label={t('preferences.notificationSound')}
                            description={t('preferences.notificationSoundDesc')}
                        />
                    </div>

                    <div className="bg-card/50 border border-border rounded-xl p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-2">
                            <LayoutGrid size={16} />
                            {t('preferences.display')}
                        </div>
                        <ToggleSwitch
                            checked={preferences.compactView}
                            onChange={(v) => updatePreference('compactView', v)}
                            label={t('preferences.compactView')}
                            description={t('preferences.compactViewDesc')}
                        />
                    </div>
                </div>
            </Card>

            {/* Plan Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <CreditCard className="text-secondary" size={20} />
                        {t('subscription.title')}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        {t('subscription.subtitle')}
                    </p>
                </div>

                <div className="bg-card/50 border border-border rounded-xl p-6 space-y-4">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="space-y-2 text-center md:text-left">
                            <div className="text-sm text-muted-foreground uppercase tracking-wider font-bold">{t('subscription.currentPlan')}</div>
                            <div key={session?.user?.plan} className={cn(
                                "text-2xl font-bold font-display inline-block px-3 py-1 rounded-lg",
                                session?.user?.plan === 'PRO_PLUS' ? "bg-gradient-to-r from-yellow-400/20 to-orange-500/20 text-yellow-300 border border-yellow-500/30" :
                                    session?.user?.plan === 'PRO' ? "bg-purple-500/20 text-purple-300 border border-purple-500/30" :
                                        "bg-muted/70 text-muted-foreground border border-border"
                            )}>
                                {session?.user?.plan?.replace('_', ' ') || t('subscription.free')}
                            </div>
                            <div className="text-sm text-muted-foreground flex items-center justify-center md:justify-start gap-2">
                                <Zap size={14} className="text-yellow-400" />
                                <span>
                                    {session?.user?.isUnlimited
                                        ? t('subscription.unlimited')
                                        : t('subscription.creditsRemaining', { count: session?.user?.credits ?? 0 })}
                                </span>
                                <button
                                    type="button"
                                    title={creditTooltip}
                                    aria-label={creditTooltip}
                                    className="text-muted-foreground hover:text-foreground transition-colors"
                                >
                                    <Info size={14} />
                                </button>
                            </div>
                            <div className="text-xs text-muted-foreground flex items-center justify-center md:justify-start gap-2">
                                <BarChart3 size={14} className="text-emerald-400" />
                                <span>{usageLabel}</span>
                            </div>
                        </div>
                        <div className="flex w-full flex-col sm:flex-row md:w-auto items-center gap-2">
                            {canOpenPortal ? (
                                <Button
                                    variant="secondary"
                                    onClick={openBillingPortal}
                                    isLoading={portalLoading}
                                    className="w-full sm:w-auto"
                                >
                                    {t('subscription.manageBilling')}
                                    <ExternalLink size={14} className="ml-2" />
                                </Button>
                            ) : null}
                            <Button
                                variant="secondary"
                                onClick={() => router.push('/pricing')}
                                className="w-full sm:w-auto"
                            >
                                {t('subscription.upgradePlan')}
                            </Button>
                            <Button
                                variant="ghost"
                                onClick={() => router.push('/pricing')}
                                className="w-full sm:w-auto"
                            >
                                {t('subscription.comparePlans')}
                            </Button>
                        </div>
                    </div>
                    {canOpenPortal ? (
                        <div className="text-xs text-muted-foreground flex items-center justify-center md:justify-start gap-2">
                            <CreditCard size={14} />
                            {t('subscription.billingPortalHint')}
                        </div>
                    ) : !billingLoading ? (
                        <div className="text-xs text-muted-foreground text-center md:text-left">
                            {t('subscription.billingUnavailable')}
                        </div>
                    ) : null}
                    {portalError ? (
                        <div className="text-xs text-red-400 text-center md:text-left">
                            {portalError}
                        </div>
                    ) : null}
                </div>
            </Card>

            {/* Appearance Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        {theme === 'dark' ? <Moon className="text-purple-400" size={20} /> : <Sun className="text-yellow-400" size={20} />}
                        {t('appearance.title')}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        {t('appearance.subtitle')}
                    </p>
                </div>

                <div className="flex items-center justify-between bg-card/50 border border-border rounded-xl p-4">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center border border-border bg-card text-foreground transition-colors">
                            {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}
                        </div>
                        <div>
                            <div className="font-medium">{t('appearance.currentTheme')}</div>
                            <div className="text-xs text-muted-foreground capitalize">{theme === 'dark' ? t('appearance.dark') : t('appearance.light')}</div>
                        </div>
                    </div>
                    <Button variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                        {t('appearance.switchTo', { mode: theme === 'dark' ? t('appearance.lightMode') : t('appearance.darkMode') })}
                    </Button>
                </div>
            </Card>

            {/* Diagnostics (Admin Only) */}
            {isAdmin ? (
                <Card className="p-6 md:p-8 space-y-6">
                    <div>
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            <Activity className="text-primary" size={20} />
                            {t('diagnostics.title')}
                        </h2>
                        <p className="text-sm text-muted-foreground mt-1">
                            {t('diagnostics.subtitle')}
                        </p>
                    </div>

                    <div className="bg-card/50 border border-border rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="space-y-2 text-center md:text-left">
                            <div className="text-sm text-muted-foreground uppercase tracking-wider font-bold">
                                {t('diagnostics.runTitle')}
                            </div>
                            <div className="text-sm text-muted-foreground">
                                {t('diagnostics.runDesc')}
                            </div>
                        </div>
                        <Button variant="secondary" onClick={() => router.push('/diagnostics')}>
                            {t('diagnostics.runButton')}
                        </Button>
                    </div>
                </Card>
            ) : null}

            {/* Danger Zone */}
            <Card className="p-6 md:p-8 space-y-6 border-red-500/20 bg-red-500/[0.02]">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2 text-red-500">
                        <ShieldAlert size={20} />
                        {t('dangerZone.title')}
                    </h2>
                    <p className="text-sm text-red-500/60 mt-1">
                        {t('dangerZone.subtitle')}
                    </p>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between gap-6 pt-4 border-t border-red-500/10">
                    <div className="space-y-1 text-center md:text-left">
                        <h3 className="font-medium text-foreground">{t('dangerZone.deleteAccount')}</h3>
                        <p className="text-sm text-muted-foreground max-w-md">
                            {t('dangerZone.deleteWarning')}
                        </p>
                        {deleteError && (
                            <p className="text-sm text-red-400 mt-2">{deleteError}</p>
                        )}
                    </div>
                    <Button
                        variant="destructive"
                        icon={Trash2}
                        onClick={() => {
                            setDeleteError('');
                            setShowDeleteModal(true);
                        }}
                    >
                        {t('dangerZone.deleteAccount')}
                    </Button>
                </div>
            </Card>

            <ConfirmModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={handleDeleteAccount}
                title={t('dangerZone.deleteConfirmTitle')}
                message={t('dangerZone.deleteConfirmBody')}
                confirmText={t('dangerZone.deleteConfirm')}
                cancelText={t('dangerZone.deleteCancel')}
                variant="danger"
                isLoading={deleteLoading}
            />
        </div>
    );
}
