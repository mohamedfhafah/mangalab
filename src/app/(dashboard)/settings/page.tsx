'use client';

import React, { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button, Input, Card } from '@/components/ui';
import { useTheme } from 'next-themes';
import { User, Mail, CreditCard, Moon, Sun, Trash2, ShieldAlert, Check, AlertTriangle, Save } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function SettingsPage() {
    const { data: session, status, update } = useSession();
    const { theme, setTheme } = useTheme();
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [mounted, setMounted] = useState(false);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
    });

    useEffect(() => {
        setMounted(true);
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

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setMessage({ type: '', text: '' });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setMessage({ type: '', text: '' });

        try {
            const response = await fetch('/api/user/update', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: formData.name }),
            });

            if (response.ok) {
                await update({ name: formData.name });
                setMessage({ type: 'success', text: 'Profil mis à jour avec succès !' });
            } else {
                setMessage({ type: 'error', text: 'Échec de la mise à jour du profil' });
            }
        } catch {
            setMessage({ type: 'error', text: 'Une erreur est survenue' });
        } finally {
            setIsLoading(false);
        }
    };

    if (!mounted) return null;

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
            <div className="border-b border-border pb-6">
                <h1 className="text-3xl font-bold font-display">Paramètres</h1>
                <p className="text-muted-foreground mt-2">Gérez vos préférences et les informations de votre compte</p>
            </div>

            {/* Profile Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <User className="text-primary" size={20} />
                        Profil
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        Mettez à jour vos informations personnelles
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6 max-w-xl">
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
                        label="Nom d'affichage"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="Votre nom"
                        icon={User}
                    />

                    <Input
                        label="Adresse Email"
                        name="email"
                        value={formData.email}
                        disabled
                        hint="L'adresse email ne peut pas être modifiée"
                        icon={Mail}
                        className="opacity-75"
                    />

                    <Button type="submit" variant="primary" isLoading={isLoading} icon={Save}>
                        Enregistrer les modifications
                    </Button>
                </form>
            </Card>

            {/* Plan Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <CreditCard className="text-secondary" size={20} />
                        Abonnement
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        Gérez votre plan actuel et vos crédits
                    </p>
                </div>

                <div className="bg-card/50 border border-border rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="space-y-2 text-center md:text-left">
                        <div className="text-sm text-muted-foreground uppercase tracking-wider font-bold">Plan Actuel</div>
                        <div key={session?.user?.plan} className={cn(
                            "text-2xl font-bold font-display inline-block px-3 py-1 rounded-lg",
                            session?.user?.plan === 'PRO_PLUS' ? "bg-gradient-to-r from-yellow-400/20 to-orange-500/20 text-yellow-300 border border-yellow-500/30" :
                                session?.user?.plan === 'PRO' ? "bg-purple-500/20 text-purple-300 border border-purple-500/30" :
                                    "bg-zinc-800 text-zinc-300 border border-zinc-700"
                        )}>
                            {session?.user?.plan?.replace('_', ' ') || 'Gratuit'}
                        </div>
                        <div className="text-sm text-zinc-400 flex items-center justify-center md:justify-start gap-2">
                            <span>⚡</span>
                            {session?.user?.credits === -1 ? 'Crédits illimités' : `${session?.user?.credits ?? 0} crédits restants`}
                        </div>
                    </div>
                    <Button variant="secondary" onClick={() => router.push('/pricing')}>
                        Mettre à niveau
                    </Button>
                </div>
            </Card>

            {/* Appearance Section */}
            <Card className="p-6 md:p-8 space-y-6">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        {theme === 'dark' ? <Moon className="text-purple-400" size={20} /> : <Sun className="text-yellow-400" size={20} />}
                        Apparence
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        Personnalisez l'interface de l'application
                    </p>
                </div>

                <div className="flex items-center justify-between bg-card/50 border border-border rounded-xl p-4">
                    <div className="flex items-center gap-4">
                        <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center border transition-colors",
                            theme === 'dark' ? "bg-zinc-800 border-zinc-700" : "bg-white border-zinc-200 text-black"
                        )}>
                            {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}
                        </div>
                        <div>
                            <div className="font-medium">Thème actuel</div>
                            <div className="text-xs text-muted-foreground capitalize">{theme === 'dark' ? 'Sombre (Par défaut)' : 'Clair'}</div>
                        </div>
                    </div>
                    <Button variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                        Basculer en mode {theme === 'dark' ? 'Clair' : 'Sombre'}
                    </Button>
                </div>
            </Card>

            {/* Danger Zone */}
            <Card className="p-6 md:p-8 space-y-6 border-red-500/20 bg-red-500/[0.02]">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2 text-red-500">
                        <ShieldAlert size={20} />
                        Zone de Danger
                    </h2>
                    <p className="text-sm text-red-500/60 mt-1">
                        Actions irréversibles pour votre compte
                    </p>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between gap-6 pt-4 border-t border-red-500/10">
                    <div className="space-y-1 text-center md:text-left">
                        <h3 className="font-medium text-zinc-200">Supprimer le compte</h3>
                        <p className="text-sm text-muted-foreground max-w-md">
                            Supprimez définitivement votre compte et toutes ses données associées. Cette action est irréversible.
                        </p>
                    </div>
                    <Button variant="destructive" icon={Trash2}>
                        Supprimer le compte
                    </Button>
                </div>
            </Card>
        </div>
    );
}
