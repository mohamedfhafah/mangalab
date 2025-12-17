'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, Button } from '@/components/ui';
import { Users, Folder, ShieldAlert, Activity, AlertTriangle, ArrowLeft, Loader2, Lock, Unlock, Clock, Globe } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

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

export default function AdminDashboard() {
    const [stats, setStats] = useState<Stats | null>(null);
    const [blockedEntities, setBlockedEntities] = useState<BlockedEntity[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'overview' | 'blocked' | 'logs'>('overview');

    const fetchStats = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/stats');
            if (!res.ok) {
                if (res.status === 403) {
                    throw new Error('Accès refusé: vous devez être administrateur');
                }
                throw new Error('Erreur lors du chargement');
            }
            const data = await res.json();
            setStats(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erreur inconnue');
        }
    }, []);

    const fetchBlockedEntities = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/blocked');
            if (res.ok) {
                const data = await res.json();
                setBlockedEntities(data.entities);
            }
        } catch (err) {
            console.error('Error fetching blocked entities:', err);
        }
    }, []);

    useEffect(() => {
        const loadData = async () => {
            setLoading(true);
            await Promise.all([fetchStats(), fetchBlockedEntities()]);
            setLoading(false);
        };
        loadData();
    }, [fetchStats, fetchBlockedEntities]);

    const handleUnblock = async (id: string) => {
        if (!confirm('Êtes-vous sûr de vouloir débloquer cette entité ?')) return;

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
            console.error('Error unblocking:', err);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-muted-foreground font-medium">Chargement du dashboard admin...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4 text-center">
                <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20">
                    <ShieldAlert size={32} className="text-red-500" />
                </div>
                <h2 className="text-2xl font-bold">Accès non autorisé</h2>
                <p className="text-muted-foreground">{error}</p>
                <Link href="/dashboard">
                    <Button variant="secondary" icon={ArrowLeft}>Retour au dashboard</Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
            <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border pb-8">
                <div>
                    <h1 className="text-3xl font-bold font-display flex items-center gap-3">
                        <ShieldAlert className="text-primary" /> Admin Dashboard
                    </h1>
                    <p className="text-muted-foreground mt-1">Surveillance et sécurité de la plateforme</p>
                </div>
                <Link href="/dashboard">
                    <Button variant="secondary" icon={ArrowLeft}>Retour</Button>
                </Link>
            </header>

            <div className="flex gap-2 border-b border-border pb-px overflow-x-auto">
                {(['overview', 'blocked', 'logs'] as const).map((tab) => (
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
                        {tab === 'overview' && "Vue d'ensemble"}
                        {tab === 'blocked' && `Entités bloquées (${blockedEntities.length})`}
                        {tab === 'logs' && "Événements"}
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
                                <div className="text-sm text-muted-foreground">Utilisateurs</div>
                                <div className="text-xs text-green-400 mt-1">+{stats.users.newToday} aujourd'hui</div>
                            </div>
                        </Card>
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-400"><Folder size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.projects.total}</div>
                                <div className="text-sm text-muted-foreground">Projets</div>
                            </div>
                        </Card>
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-red-500/10 rounded-xl text-red-400"><Lock size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.security.blockedEntities}</div>
                                <div className="text-sm text-muted-foreground">Entités bloquées</div>
                            </div>
                        </Card>
                        <Card className="p-6 flex items-center gap-4">
                            <div className="p-3 bg-green-500/10 rounded-xl text-green-400"><Activity size={24} /></div>
                            <div>
                                <div className="text-2xl font-bold">{stats.usage.requestsToday}</div>
                                <div className="text-sm text-muted-foreground">Requêtes (24h)</div>
                                <div className="text-xs text-muted-foreground mt-1">{stats.usage.successRate}% succès</div>
                            </div>
                        </Card>
                    </div>

                    <Card className="p-6 space-y-4">
                        <h2 className="text-xl font-bold">Événements de sécurité récents</h2>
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
                                                {event.type.replace(/_/g, ' ')}
                                            </span>
                                            <div>
                                                <div className="text-sm font-mono text-white">{event.ipAddress}</div>
                                                <div className="text-xs text-muted-foreground">{event.reason}</div>
                                            </div>
                                        </div>
                                        <div className="text-xs text-muted-foreground whitespace-nowrap">
                                            {new Date(event.createdAt).toLocaleString('fr-FR')}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-muted-foreground">Aucun événement de sécurité récent</div>
                        )}
                    </Card>
                </div>
            )}

            {activeTab === 'blocked' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <Card className="p-0 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-white/5 text-muted-foreground font-semibold uppercase text-xs">
                                    <tr>
                                        <th className="px-6 py-4">Type</th>
                                        <th className="px-6 py-4">Valeur</th>
                                        <th className="px-6 py-4">Raison</th>
                                        <th className="px-6 py-4">Date</th>
                                        <th className="px-6 py-4 text-right">Actions</th>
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
                                            <td className="px-6 py-4 text-zinc-500">{new Date(entity.blockedAt).toLocaleDateString('fr-FR')}</td>
                                            <td className="px-6 py-4 text-right">
                                                <Button size="sm" variant="destructive" onClick={() => handleUnblock(entity.id)} icon={Unlock} className="h-8 px-2">
                                                    Débloquer
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                    {blockedEntities.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                                                Aucune entité bloquée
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
                                            {event.type.replace(/_/g, ' ')}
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
                                        {new Date(event.createdAt).toLocaleString('fr-FR')}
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
