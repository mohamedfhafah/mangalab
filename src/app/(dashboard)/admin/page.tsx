'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, Button, Input } from '@/components/ui';
import { Users, Folder, ShieldAlert, Activity, ArrowLeft, Lock, Unlock, Clock, Globe, Search, Plus, Minus, Crown, Ban, CheckCircle } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/logger';
import { useTranslations } from 'next-intl';

const logger = createLogger('admin-page');

interface Stats {
    users: { total: number; newToday: number };
    projects: { total: number };
    security: {
        blockedEntities: number;
        activeRateLimits: number;
        securityEventsThisWeek: number;
        eventsBreakdown: Record<string, number>;
    };
    usage: {
        requestsToday: number;
        failedToday: number;
        successRate: string;
    };
    latestSecurityEvents: Array<{
        id: string;
        type: string;
        ipAddress: string;
        reason: string;
        createdAt: string;
        resolved: boolean;
    }>;
}

interface BlockedEntity {
    id: string;
    type: 'IP' | 'FINGERPRINT' | 'USER';
    value: string;
    reason: string;
    blockedAt: string;
    expiresAt: string | null;
}

interface AdminUser {
    id: string;
    name: string;
    email: string;
    image: string | null;
    plan: 'FREE' | 'PRO' | 'PRO_PLUS';
    credits: number;
    isAdmin: boolean;
    emailVerified: string | null;
    subscriptionStatus: string;
    billingPeriod: string | null;
    createdAt: string;
    lastLoginAt: string | null;
    projectCount: number;
}

export default function AdminDashboard() {
    const t = useTranslations('admin');
    const [stats, setStats] = useState<Stats | null>(null);
    const [blockedEntities, setBlockedEntities] = useState<BlockedEntity[]>([]);
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [userSearch, setUserSearch] = useState('');
    const [userPage, setUserPage] = useState(1);
    const [userTotal, setUserTotal] = useState(0);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'blocked' | 'logs'>('overview');

    const fetchStats = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/stats');
            if (!res.ok) {
                if (res.status === 403) {
                    throw new Error(t('accessDeniedDesc'));
                }
                throw new Error(t('loadingError')); // Using t('loadingError') if it exists, otherwise fallback below
            }
            const data = await res.json();
            setStats(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('unknownError'));
        }
    }, [t]);

    const fetchBlockedEntities = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/blocked');
            if (res.ok) {
                const data = await res.json();
                setBlockedEntities(data.entities);
            }
        } catch (err) {
            logger.error('Failed to fetch blocked entities', err);
        }
    }, []);

    const fetchUsers = useCallback(async (search = '', page = 1) => {
        try {
            const res = await fetch(`/api/admin/users?search=${encodeURIComponent(search)}&page=${page}&limit=20`);
            if (res.ok) {
                const data = await res.json();
                setUsers(data.users);
                setUserTotal(data.pagination.total);
            }
        } catch (err) {
            logger.error('Failed to fetch users', err);
        }
    }, []);

    const handleUserAction = async (userId: string, action: string, value?: string | number) => {
        setActionLoading(userId);
        try {
            const res = await fetch('/api/admin/users', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, action, value }),
            });

            if (res.ok) {
                const data = await res.json();
                // Update user in list
                setUsers(prev => prev.map(u => u.id === userId ? { ...u, ...data.user } : u));
                alert(data.message);
            } else {
                const data = await res.json();
                alert(data.error || 'Action failed');
            }
        } catch (err) {
            logger.error('User action failed', err);
            alert('Action failed');
        } finally {
            setActionLoading(null);
        }
    };

    useEffect(() => {
        const loadData = async () => {
            setLoading(true);
            await Promise.all([fetchStats(), fetchBlockedEntities(), fetchUsers()]);
            setLoading(false);
        };
        loadData();
    }, [fetchStats, fetchBlockedEntities, fetchUsers]);

    useEffect(() => {
        if (activeTab === 'users') {
            const debounce = setTimeout(() => fetchUsers(userSearch, userPage), 300);
            return () => clearTimeout(debounce);
        }
    }, [userSearch, userPage, activeTab, fetchUsers]);

    const handleUnblock = async (id: string) => {
        if (!confirm(t('security.unblockConfirm'))) return;

        try {
            const res = await fetch('/api/admin/blocked', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
            });

            if (res.ok) {
                setBlockedEntities(prev => prev.filter(e => e.id !== id));
                fetchStats();
            }
        } catch (err) {
            logger.error('Failed to unblock entity', err);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-muted-foreground font-medium">{t('loading')}</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4 text-center">
                <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20">
                    <ShieldAlert size={32} className="text-red-500" />
                </div>
                <h2 className="text-2xl font-bold">{t('accessDenied')}</h2>
                <p className="text-muted-foreground">{error}</p>
                <Link href="/dashboard">
                    <Button variant="secondary" icon={ArrowLeft}>{t('backToDashboard')}</Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
            <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border pb-8">
                <div>
                    <h1 className="text-3xl font-bold font-display flex items-center gap-3">
                        <ShieldAlert className="text-primary" /> {t('title')}
                    </h1>
                    <p className="text-muted-foreground mt-1">{t('subtitle')}</p>
                </div>
                <Link href="/dashboard">
                    <Button variant="secondary" icon={ArrowLeft}>{t('back')}</Button>
                </Link>
            </header>

            <div className="flex gap-2 border-b border-border pb-px overflow-x-auto">
                {(['overview', 'users', 'blocked', 'logs'] as const).map((tab) => (
                    <button
                        key={tab}
                        className={cn(
                            "px-4 py-2 text-sm font-medium rounded-t-lg transition-colors border-b-2",
                            activeTab === tab
                                ? "border-primary text-primary bg-primary/5"
                                : "border-transparent text-muted-foreground hover:text-white hover:bg-white/5"
                        )}
                        onClick={() => setActiveTab(tab)}
                    >
                        {tab === 'overview' && t('tabs.overview')}
                        {tab === 'users' && t('tabs.users', { count: userTotal })}
                        {tab === 'blocked' && t('tabs.blocked', { count: blockedEntities.length })}
                        {tab === 'logs' && t('tabs.logs')}
                    </button>
                ))}
            </div>

            {activeTab === 'overview' && stats && (
                <div className="space-y-8 animate-in fade-in duration-300">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-violet-500/10 rounded-xl text-violet-400"><Users size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.users.total}</div>
                                <div className="text-sm text-muted-foreground">{t('stats.users')}</div>
                                <div className="text-xs text-green-400 mt-1">{t('stats.newToday', { count: stats.users.newToday })}</div>
                            </div>
                        </Card>
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-400"><Folder size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.projects.total}</div>
                                <div className="text-sm text-muted-foreground">{t('stats.projects')}</div>
                            </div>
                        </Card>
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-red-500/10 rounded-xl text-red-400"><Lock size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.security.blockedEntities}</div>
                                <div className="text-sm text-muted-foreground">{t('stats.blocked')}</div>
                            </div>
                        </Card>
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-green-500/10 rounded-xl text-green-400"><Activity size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.usage.requestsToday}</div>
                                <div className="text-sm text-muted-foreground">{t('stats.requests')}</div>
                                <div className="text-xs text-muted-foreground mt-1">{t('stats.success', { rate: stats.usage.successRate })}</div>
                            </div>
                        </Card>
                    </div>

                    <Card className="p-6 space-y-4">
                        <h2 className="text-xl font-bold">{t('security.recentEvents')}</h2>
                        {stats.latestSecurityEvents.length > 0 ? (
                            <div className="divide-y divide-white/5">
                                {stats.latestSecurityEvents.map(event => (
                                    <div key={event.id} className="py-3 flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-4">
                                            <span className={cn(
                                                "px-2 py-1 rounded text-xs font-bold uppercase tracking-wider",
                                                event.type === 'SUSPICIOUS_ACTIVITY' ? "bg-yellow-500/10 text-yellow-400" :
                                                    event.type === 'RATE_LIMIT_EXCEEDED' ? "bg-red-500/10 text-red-400" :
                                                        event.type === 'BLOCKED' ? "bg-red-500/20 text-red-500" :
                                                            "bg-blue-500/10 text-blue-400"
                                            )}>
                                                {t(`security.types.${event.type}` as any, { defaultValue: event.type.replace(/_/g, ' ') })}
                                            </span>
                                            <div>
                                                <div className="text-sm font-mono text-white">{event.ipAddress}</div>
                                                <div className="text-xs text-muted-foreground">{event.reason}</div>
                                            </div>
                                        </div>
                                        <div className="text-xs text-muted-foreground whitespace-nowrap">
                                            {new Date(event.createdAt).toLocaleString()}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-muted-foreground">{t('security.noEvents')}</div>
                        )}
                    </Card>
                </div>
            )}

            {activeTab === 'users' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                        <div className="relative flex-1 max-w-md">
                            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder={t('users.search')}
                                value={userSearch}
                                onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }}
                                className="pl-10"
                            />
                        </div>
                        <div className="text-sm text-muted-foreground">
                            {t('users.count', { current: users.length, total: userTotal })}
                        </div>
                    </div>

                    <Card className="p-0 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-white/5 text-muted-foreground font-semibold uppercase text-xs">
                                    <tr>
                                        <th className="px-4 py-3">{t('users.table.user')}</th>
                                        <th className="px-4 py-3">{t('users.table.plan')}</th>
                                        <th className="px-4 py-3">{t('users.table.credits')}</th>
                                        <th className="px-4 py-3">{t('users.table.projects')}</th>
                                        <th className="px-4 py-3">{t('users.table.joined')}</th>
                                        <th className="px-4 py-3 text-right">{t('users.table.actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {users.map(user => (
                                        <tr key={user.id} className="hover:bg-white/5 transition-colors">
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center text-white text-xs font-bold">
                                                        {user.name?.charAt(0).toUpperCase() || '?'}
                                                    </div>
                                                    <div>
                                                        <div className="font-medium text-white flex items-center gap-2">
                                                            {user.name}
                                                            {user.isAdmin && <Crown size={14} className="text-yellow-500" />}
                                                            {user.emailVerified && <CheckCircle size={14} className="text-green-500" />}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">{user.email}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className={cn(
                                                    "px-2 py-1 rounded text-xs font-bold uppercase",
                                                    user.plan === 'PRO_PLUS' ? "bg-gradient-to-r from-violet-500/20 to-pink-500/20 text-pink-400" :
                                                        user.plan === 'PRO' ? "bg-violet-500/10 text-violet-400" :
                                                            "bg-white/10 text-zinc-400"
                                                )}>
                                                    {user.plan.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 font-mono">{user.credits}</td>
                                            <td className="px-4 py-3">{user.projectCount}</td>
                                            <td className="px-4 py-3 text-zinc-500 text-xs">
                                                {new Date(user.createdAt).toLocaleDateString()}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 w-7 p-0"
                                                        title={t('users.actions.addCredits')}
                                                        onClick={() => handleUserAction(user.id, 'addCredits', 10)}
                                                        disabled={actionLoading === user.id}
                                                    >
                                                        <Plus size={14} />
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 w-7 p-0"
                                                        title={t('users.actions.removeCredits')}
                                                        onClick={() => handleUserAction(user.id, 'addCredits', -10)}
                                                        disabled={actionLoading === user.id}
                                                    >
                                                        <Minus size={14} />
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className={cn("h-7 w-7 p-0", user.isAdmin && "text-yellow-500")}
                                                        title={user.isAdmin ? t('users.actions.removeAdmin') : t('users.actions.makeAdmin')}
                                                        onClick={() => handleUserAction(user.id, 'toggleAdmin')}
                                                        disabled={actionLoading === user.id}
                                                    >
                                                        <Crown size={14} />
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 w-7 p-0 text-red-400"
                                                        title={t('users.actions.ban')}
                                                        onClick={() => {
                                                            const reason = prompt(t('users.actions.banReason'));
                                                            if (reason) handleUserAction(user.id, 'ban', reason);
                                                        }}
                                                        disabled={actionLoading === user.id}
                                                    >
                                                        <Ban size={14} />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {users.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                                                {t('users.notFound')}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {userTotal > 20 && (
                        <div className="flex justify-center gap-2">
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={userPage === 1}
                                onClick={() => setUserPage(p => p - 1)}
                            >
                                {t('users.pagination.previous')}
                            </Button>
                            <span className="px-4 py-2 text-sm text-muted-foreground">
                                {t('users.pagination.page', { current: userPage, total: Math.ceil(userTotal / 20) })}
                            </span>
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={userPage >= Math.ceil(userTotal / 20)}
                                onClick={() => setUserPage(p => p + 1)}
                            >
                                {t('users.pagination.next')}
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'blocked' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <Card className="p-0 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-white/5 text-muted-foreground font-semibold uppercase text-xs">
                                    <tr>
                                        <th className="px-6 py-4">{t('blocked.table.type')}</th>
                                        <th className="px-6 py-4">{t('blocked.table.value')}</th>
                                        <th className="px-6 py-4">{t('blocked.table.reason')}</th>
                                        <th className="px-6 py-4">{t('blocked.table.date')}</th>
                                        <th className="px-6 py-4 text-right">{t('users.table.actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {blockedEntities.map(entity => (
                                        <tr key={entity.id} className="hover:bg-white/5 transition-colors">
                                            <td className="px-6 py-4">
                                                <span className={cn(
                                                    "px-2 py-1 rounded text-xs font-bold uppercase tracking-wider border",
                                                    entity.type === 'IP' ? "bg-purple-500/10 text-purple-400 border-purple-500/20" :
                                                        entity.type === 'FINGERPRINT' ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" :
                                                            "bg-orange-500/10 text-orange-400 border-orange-500/20"
                                                )}>
                                                    {entity.type}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 font-mono text-zinc-300">{entity.value.slice(0, 30)}{entity.value.length > 30 ? '...' : ''}</td>
                                            <td className="px-6 py-4 text-zinc-400">{entity.reason}</td>
                                            <td className="px-6 py-4 text-zinc-500">{new Date(entity.blockedAt).toLocaleDateString()}</td>
                                            <td className="px-6 py-4 text-right">
                                                <Button size="sm" variant="destructive" onClick={() => handleUnblock(entity.id)} icon={Unlock} className="h-8 px-2">
                                                    {t('security.unblock')}
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                    {blockedEntities.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                                                {t('blocked.notFound')}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            )}

            {activeTab === 'logs' && stats && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <Card className="overflow-hidden">
                        <div className="divide-y divide-white/5">
                            {stats.latestSecurityEvents.map(event => (
                                <div key={event.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02]">
                                    <div className="flex items-start gap-4">
                                        <span className={cn(
                                            "mt-1 px-2 py-1 rounded text-xs font-bold uppercase tracking-wider w-fit",
                                            event.type === 'SUSPICIOUS_ACTIVITY' ? "bg-yellow-500/10 text-yellow-400" :
                                                event.type === 'RATE_LIMIT_EXCEEDED' ? "bg-red-500/10 text-red-400" :
                                                    event.type === 'BLOCKED' ? "bg-red-500/20 text-red-500" :
                                                        "bg-blue-500/10 text-blue-400"
                                        )}>
                                            {t(`security.types.${event.type}` as any, { defaultValue: event.type.replace(/_/g, ' ') })}
                                        </span>
                                        <div>
                                            <div className="flex items-center gap-2 text-sm font-mono text-white">
                                                <Globe size={14} className="text-muted-foreground" />
                                                {event.ipAddress}
                                            </div>
                                            <div className="text-sm text-zinc-400 mt-1">{event.reason}</div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground sm:text-right">
                                        <Clock size={14} />
                                        {new Date(event.createdAt).toLocaleString()}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}
