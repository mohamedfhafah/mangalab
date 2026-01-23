'use client';

import { useEffect, useState } from 'react';
import { X, Sparkles, Zap, Crown, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PaymentSuccessModalProps {
    isOpen: boolean;
    onClose: () => void;
    creditsAdded: number;
    newBalance: number;
    type?: 'credits' | 'subscription';
    planName?: string;
}

export function PaymentSuccessModal({
    isOpen,
    onClose,
    creditsAdded,
    newBalance,
    type = 'credits',
    planName,
}: PaymentSuccessModalProps) {
    const [showConfetti, setShowConfetti] = useState(false);
    const [animationStage, setAnimationStage] = useState(0);
    const [confettiParticles, setConfettiParticles] = useState<Array<{
        left: string;
        delay: string;
        duration: string;
        rotation: string;
    }>>([]);

    useEffect(() => {
        const timeouts: Array<ReturnType<typeof setTimeout>> = [];
        const schedule = (fn: () => void, delay: number) => {
            timeouts.push(setTimeout(fn, delay));
        };

        if (isOpen) {
            // Stagger animations
            schedule(() => setAnimationStage(0), 0);
            schedule(() => setAnimationStage(1), 100);
            schedule(() => setAnimationStage(2), 300);
            schedule(() => setAnimationStage(3), 500);
            schedule(() => setShowConfetti(true), 200);

            // Generate confetti data
            schedule(() => {
                setConfettiParticles([...Array(50)].map(() => ({
                    left: `${Math.random() * 100}%`,
                    delay: `${Math.random() * 2}s`,
                    duration: `${2 + Math.random() * 2}s`,
                    rotation: `${Math.random() * 360}deg`
                })));
            }, 0);
        } else {
            schedule(() => {
                setShowConfetti(false);
                setAnimationStage(0);
                setConfettiParticles([]);
            }, 0);
        }

        return () => {
            timeouts.forEach(clearTimeout);
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
            {/* Backdrop with blur */}
            <div
                className={cn(
                    "absolute inset-0 bg-black/60 backdrop-blur-md transition-opacity duration-500",
                    animationStage >= 1 ? "opacity-100" : "opacity-0"
                )}
                onClick={onClose}
            />

            {/* Confetti particles */}
            {showConfetti && (
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    {confettiParticles.map((particle, i) => (
                        <div
                            key={i}
                            className="absolute animate-confetti"
                            style={{
                                left: particle.left,
                                top: '-10px',
                                animationDelay: particle.delay,
                                animationDuration: particle.duration,
                            }}
                        >
                            <div
                                className={cn(
                                    "w-3 h-3 rounded-sm",
                                    i % 5 === 0 ? "bg-amber-400" :
                                        i % 5 === 1 ? "bg-violet-500" :
                                            i % 5 === 2 ? "bg-cyan-400" :
                                                i % 5 === 3 ? "bg-pink-500" :
                                                    "bg-green-400"
                                )}
                                style={{
                                    transform: `rotate(${particle.rotation})`,
                                }}
                            />
                        </div>
                    ))}
                </div>
            )}

            {/* Modal */}
            <div
                className={cn(
                    "relative z-10 w-full max-w-md mx-4 transform transition-all duration-500",
                    animationStage >= 2 ? "scale-100 opacity-100" : "scale-90 opacity-0"
                )}
            >
                {/* Glowing border effect */}
                <div className="absolute -inset-1 bg-gradient-to-r from-amber-500 via-violet-500 to-cyan-500 rounded-3xl blur-lg opacity-50 animate-pulse" />

                {/* Main card */}
                <div className="relative bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
                    {/* Top gradient bar */}
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-violet-500 to-cyan-500" />

                    {/* Close button */}
                    <button
                        onClick={onClose}
                        className="absolute top-4 right-4 p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors text-zinc-400 hover:text-white z-10"
                    >
                        <X size={20} />
                    </button>

                    {/* Content */}
                    <div className="p-8 pt-10 text-center">
                        {/* Success icon with glow */}
                        <div
                            className={cn(
                                "relative mx-auto w-24 h-24 mb-6 transition-all duration-700",
                                animationStage >= 3 ? "scale-100 opacity-100" : "scale-50 opacity-0"
                            )}
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-amber-500 to-violet-500 rounded-full blur-xl opacity-50 animate-pulse" />
                            <div className="relative w-full h-full bg-gradient-to-br from-amber-500 to-violet-600 rounded-full flex items-center justify-center shadow-lg shadow-amber-500/30">
                                {type === 'subscription' ? (
                                    <Crown size={40} className="text-white" />
                                ) : (
                                    <CheckCircle2 size={48} className="text-white" />
                                )}
                            </div>
                            {/* Sparkle decorations */}
                            <Sparkles className="absolute -top-2 -right-2 text-amber-400 animate-bounce" size={20} />
                            <Sparkles className="absolute -bottom-1 -left-3 text-violet-400 animate-bounce delay-150" size={16} />
                        </div>

                        {/* Title */}
                        <h2 className="text-2xl font-bold text-white mb-2">
                            {type === 'subscription' ? 'Welcome to ' + planName + '!' : 'Payment Successful!'}
                        </h2>

                        {/* Subtitle */}
                        <p className="text-zinc-400 mb-8">
                            {type === 'subscription'
                                ? 'Your account has been upgraded successfully'
                                : 'Your credits have been added to your account'
                            }
                        </p>

                        {/* Credits display */}
                        <div className="relative mb-8">
                            <div className="absolute inset-0 bg-gradient-to-r from-amber-500/20 via-violet-500/20 to-cyan-500/20 rounded-2xl blur-lg" />
                            <div className="relative bg-zinc-800/80 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
                                <div className="flex items-center justify-center gap-3 mb-2">
                                    <Zap className="text-amber-400" size={28} />
                                    <span className="text-5xl font-bold bg-gradient-to-r from-amber-400 via-violet-400 to-cyan-400 bg-clip-text text-transparent">
                                        +{creditsAdded}
                                    </span>
                                </div>
                                <p className="text-zinc-400 text-sm uppercase tracking-wider font-medium">
                                    Credits Added
                                </p>
                            </div>
                        </div>

                        {/* New balance */}
                        <div className="flex items-center justify-center gap-2 text-zinc-300 mb-8">
                            <span className="text-sm">New Balance:</span>
                            <span className="font-bold text-lg text-white">{newBalance.toLocaleString()}</span>
                            <span className="text-sm">credits</span>
                        </div>

                        {/* CTA Button */}
                        <button
                            onClick={onClose}
                            className="w-full py-4 px-6 bg-gradient-to-r from-amber-500 via-violet-500 to-cyan-500 rounded-xl font-bold text-white shadow-lg shadow-violet-500/30 hover:shadow-violet-500/50 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                        >
                            Start Creating Magic ✨
                        </button>
                    </div>
                </div>
            </div>

            {/* CSS for confetti animation */}
            <style jsx>{`
                @keyframes confetti {
                    0% {
                        transform: translateY(0) rotate(0deg);
                        opacity: 1;
                    }
                    100% {
                        transform: translateY(100vh) rotate(720deg);
                        opacity: 0;
                    }
                }
                .animate-confetti {
                    animation: confetti linear forwards;
                }
            `}</style>
        </div>
    );
}
