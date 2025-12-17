'use client';

import Link from 'next/link';
import { Button, MangaBackground, Card } from '@/components/ui';
import { Check, X, Sparkles, Zap, Crown, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const plans = [
    {
        name: 'Gratuit',
        price: '0€',
        period: '/mois',
        description: 'Parfait pour découvrir MangaLab',
        features: [
            { text: '3 crédits gratuits', included: true },
            { text: 'Résolution HD (1080p)', included: true },
            { text: 'Tous les styles de couleur', included: true },
            { text: 'Traduction (10+ langues)', included: true },
            { text: 'Support prioritaire', included: false },
            { text: 'Résolution 4K', included: false },
        ],
        cta: 'Commencer',
        href: '/register',
        popular: false,
        icon: Sparkles,
        color: 'text-zinc-400',
        bg: 'bg-zinc-800/50',
        border: 'border-white/5'
    },
    {
        name: 'Pro',
        price: '9.99€',
        period: '/mois',
        description: 'Pour les passionnés de manga',
        features: [
            { text: '50 crédits / mois', included: true },
            { text: 'Résolution HD+ (1440p)', included: true },
            { text: 'Tous les styles de couleur', included: true },
            { text: 'Traduction (10+ langues)', included: true },
            { text: 'Pas de filigrane', included: true },
            { text: 'Résolution 4K', included: false },
        ],
        cta: 'Choisir Pro',
        href: '/register?plan=pro',
        popular: true,
        icon: Zap,
        color: 'text-yellow-400',
        bg: 'bg-card/80',
        border: 'border-yellow-500/30'
    },
    {
        name: 'Pro+',
        price: '19.99€',
        period: '/mois',
        description: 'La puissance ultime pour vos mangas',
        features: [
            { text: 'Crédits illimités', included: true },
            { text: 'Résolution 4K (2160p)', included: true },
            { text: 'Style personnalisé (Prompt)', included: true },
            { text: 'Traduction instantanée', included: true },
            { text: 'Support VIP', included: true },
            { text: 'Accès API (Bientôt)', included: true },
        ],
        cta: 'Choisir Pro+',
        href: '/register?plan=pro_plus',
        popular: false,
        icon: Crown,
        color: 'text-purple-400',
        bg: 'bg-zinc-800/50',
        border: 'border-white/5'
    },
];

export default function PricingPage() {
    return (
        <div className="min-h-screen relative overflow-hidden flex flex-col pt-24 pb-12">
            {/* Manga Background */}
            {/* Background handled by Layout */}

            <div className="container relative z-10 px-4 md:px-6 mx-auto flex-1 flex flex-col">
                <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
                    <h1 className="text-4xl md:text-6xl font-black font-display tracking-tight text-foreground mb-6">
                        Des tarifs simples et
                        <span className="block bg-gradient-to-r from-violet-500 to-cyan-500 bg-clip-text text-transparent">
                            Transparents
                        </span>
                    </h1>
                    <p className="text-xl text-muted-foreground">
                        Choisissez le plan qui correspond à vos besoins de lecture.
                        Changez d'avis à tout moment.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-7xl mx-auto w-full mb-20">
                    {plans.map((plan) => (
                        <div
                            key={plan.name}
                            className={cn(
                                "relative flex flex-col p-8 rounded-2xl backdrop-blur-xl transition-all duration-300 group hover:-translate-y-2",
                                plan.popular ? "bg-card border-yellow-500/30 shadow-[0_0_40px_rgba(234,179,8,0.1)] ring-1 ring-yellow-500/20" : "bg-card/50 border-border hover:border-primary/50",
                                "border"
                            )}
                        >
                            {plan.popular && (
                                <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 md:translate-x-0 md:right-8 bg-gradient-to-r from-yellow-500 to-orange-500 text-black text-xs font-bold px-3 py-1 rounded-full shadow-lg flex items-center gap-1">
                                    <Sparkles size={12} className="fill-current" />
                                    <span>LE PLUS POPULAIRE</span>
                                </div>
                            )}

                            <div className="mb-8">
                                <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center mb-6 border shadow-inner",
                                    plan.name === 'Pro' ? "bg-gradient-to-br from-yellow-500/20 to-orange-600/20 text-yellow-500 border-yellow-500/20" :
                                        plan.name === 'Pro+' ? "bg-gradient-to-br from-purple-500/20 to-pink-600/20 text-purple-500 border-purple-500/20" :
                                            "bg-muted text-muted-foreground border-border"
                                )}>
                                    <plan.icon size={28} />
                                </div>
                                <h2 className="text-2xl font-bold mb-2 text-foreground">{plan.name}</h2>
                                <p className="text-muted-foreground text-sm h-10">{plan.description}</p>
                            </div>

                            <div className="mb-8 flex items-baseline gap-1">
                                <span className={cn("text-4xl font-bold font-display text-foreground")}>{plan.price}</span>
                                <span className="text-muted-foreground">{plan.period}</span>
                            </div>

                            <ul className="space-y-4 mb-8 flex-1">
                                {plan.features.map((feature, index) => (
                                    <li key={index} className={cn("flex items-start gap-3 text-sm", feature.included ? "text-foreground" : "text-muted-foreground/50")}>
                                        {feature.included ? (
                                            <div className="mt-0.5 p-0.5 rounded-full bg-green-500/20 text-green-500 flex-shrink-0">
                                                <Check size={12} strokeWidth={3} />
                                            </div>
                                        ) : (
                                            <div className="mt-0.5 p-0.5 rounded-full bg-muted text-muted-foreground flex-shrink-0">
                                                <X size={12} strokeWidth={3} />
                                            </div>
                                        )}
                                        {feature.text}
                                    </li>
                                ))}
                            </ul>

                            <Link href={plan.href} className="w-full mt-auto">
                                <Button
                                    variant={plan.popular ? 'cosmic' : 'secondary'}
                                    className="w-full"
                                    size="lg"
                                >
                                    {plan.cta}
                                </Button>
                            </Link>
                        </div>
                    ))}
                </div>

                <div className="max-w-4xl mx-auto w-full">
                    <h2 className="text-2xl font-bold text-center mb-10 text-foreground">Questions Fréquentes</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {[
                            { q: "Comment fonctionnent les crédits ?", a: "Un crédit vous permet de traiter une page de manga (colorisation ou traduction). Les crédits sont renouvelés chaque mois selon votre plan." },
                            { q: "Puis-je annuler à tout moment ?", a: "Oui, absolument. Vous pouvez annuler votre abonnement en un clic depuis votre tableau de bord. Sans engagement de durée." },
                            { q: "Quelle est la qualité des images ?", a: "Le plan Gratuit offre du 1080p. Le Pro monte à 1440p et le Pro+ atteint la 4K via upscaling IA pour une netteté parfaite sur grand écran." },
                            { q: "Les mangas traduits sont-ils éditables ?", a: "Oui ! Vous avez accès à un éditeur complet pour modifier le texte traduit si besoin avant de télécharger le résultat final." }
                        ].map((faq, i) => (
                            <div key={i} className="p-6 rounded-xl bg-card/40 border border-border hover:bg-card/60 transition-colors backdrop-blur-sm shadow-sm">
                                <h3 className="font-bold mb-2 flex items-center gap-2 text-foreground">
                                    <HelpCircle size={16} className="text-secondary" />
                                    {faq.q}
                                </h3>
                                <p className="text-sm text-muted-foreground leading-relaxed pl-6">{faq.a}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
