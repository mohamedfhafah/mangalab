'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui';
import { createLogger } from '@/lib/utils/logger';
import {
    Sparkles,
    Mail,
    CheckCircle2,
    Gift,
    Zap,
    RefreshCw,
    X
} from 'lucide-react';

const logger = createLogger('welcome-modal');

interface WelcomeModalProps {
    isOpen: boolean;
    onClose: () => void;
    userName: string;
    userEmail: string;
}

export function WelcomeModal({ isOpen, onClose, userName, userEmail }: WelcomeModalProps) {
    const [resending, setResending] = useState(false);
    const [resendSuccess, setResendSuccess] = useState(false);

    if (!isOpen) return null;

    const handleResendEmail = async () => {
        setResending(true);
        try {
            const res = await fetch('/api/auth/resend-verification', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: userEmail }),
            });
            const data = await res.json();
            if (data.success) {
                setResendSuccess(true);
            }
        } catch (error) {
            logger.error('Failed to resend verification email', error);
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="relative w-full max-w-lg bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f0f23] rounded-3xl border border-primary/20 shadow-2xl animate-in zoom-in-95 fade-in duration-500 overflow-hidden">
                {/* Close button */}
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground transition-colors z-10"
                >
                    <X size={20} />
                </button>

                {/* Decorative gradient orbs */}
                <div className="absolute -top-20 -right-20 w-40 h-40 bg-primary/30 rounded-full blur-3xl" />
                <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-secondary/30 rounded-full blur-3xl" />

                {/* Content */}
                <div className="relative p-8 text-center">
                    {/* Celebration icon */}
                    <div className="relative mx-auto mb-6">
                        <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center animate-pulse">
                            <Sparkles className="w-12 h-12 text-white" />
                        </div>
                        {/* Floating sparkles */}
                        <div className="absolute -top-2 -right-2 animate-bounce delay-100">
                            <Sparkles className="w-6 h-6 text-yellow-400" />
                        </div>
                        <div className="absolute -bottom-1 -left-3 animate-bounce delay-300">
                            <Sparkles className="w-5 h-5 text-pink-400" />
                        </div>
                    </div>

                    {/* Welcome text */}
                    <h1 className="text-3xl font-bold mb-2 bg-gradient-to-r from-white via-purple-200 to-pink-200 bg-clip-text text-transparent">
                        Welcome to MangaLab! 🎉
                    </h1>
                    <p className="text-lg text-muted-foreground mb-8">
                        Hey <span className="text-primary font-semibold">{userName}</span>, your account is ready!
                    </p>

                    {/* Email verification card */}
                    <div className="bg-black/30 backdrop-blur-sm rounded-2xl p-6 border border-white/10 mb-6">
                        <div className="flex items-center justify-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                                <Mail className="w-5 h-5 text-amber-400" />
                            </div>
                            <div className="text-left">
                                <p className="font-semibold text-foreground">Verify your email</p>
                                <p className="text-sm text-muted-foreground">{userEmail}</p>
                            </div>
                        </div>

                        {/* Free credits incentive */}
                        <div className="flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-primary/20 to-secondary/20 rounded-xl mb-4">
                            <Gift className="w-5 h-5 text-primary" />
                            <span className="font-semibold">Get</span>
                            <div className="flex items-center gap-1 px-2 py-0.5 bg-primary/30 rounded-full">
                                <Zap className="w-4 h-4 text-amber-400" />
                                <span className="font-bold text-amber-400">3 Free Credits</span>
                            </div>
                        </div>

                        <p className="text-sm text-muted-foreground mb-4">
                            We've sent a verification email to your inbox. Click the link to verify and claim your free credits!
                        </p>

                        {resendSuccess ? (
                            <div className="flex items-center justify-center gap-2 text-green-400">
                                <CheckCircle2 size={16} />
                                <span className="text-sm">Email sent! Check your inbox.</span>
                            </div>
                        ) : (
                            <button
                                onClick={handleResendEmail}
                                disabled={resending}
                                className="text-sm text-primary hover:text-primary/80 transition-colors disabled:opacity-50 flex items-center gap-2 mx-auto"
                            >
                                {resending ? (
                                    <RefreshCw size={14} className="animate-spin" />
                                ) : (
                                    <Mail size={14} />
                                )}
                                Resend verification email
                            </button>
                        )}
                    </div>

                    {/* Steps */}
                    <div className="grid grid-cols-3 gap-4 mb-6">
                        <div className="text-center">
                            <div className="w-8 h-8 mx-auto mb-2 rounded-full bg-green-500/20 flex items-center justify-center">
                                <CheckCircle2 className="w-4 h-4 text-green-400" />
                            </div>
                            <p className="text-xs text-muted-foreground">Account Created</p>
                        </div>
                        <div className="text-center">
                            <div className="w-8 h-8 mx-auto mb-2 rounded-full bg-amber-500/20 flex items-center justify-center border-2 border-dashed border-amber-500/50">
                                <span className="text-xs font-bold text-amber-400">2</span>
                            </div>
                            <p className="text-xs text-amber-400">Verify Email</p>
                        </div>
                        <div className="text-center">
                            <div className="w-8 h-8 mx-auto mb-2 rounded-full bg-muted flex items-center justify-center">
                                <span className="text-xs font-bold text-muted-foreground">3</span>
                            </div>
                            <p className="text-xs text-muted-foreground">Get Credits</p>
                        </div>
                    </div>

                    {/* CTA */}
                    <Button
                        variant="cosmic"
                        className="w-full"
                        onClick={onClose}
                    >
                        Got it! I'll check my email
                    </Button>

                    <p className="text-xs text-muted-foreground mt-4">
                        You can still explore the app, but credits are unlocked after verification.
                    </p>
                </div>
            </div>
        </div>
    );
}
