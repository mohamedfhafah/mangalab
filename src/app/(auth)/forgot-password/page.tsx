'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Button, Input, Card } from '@/components/ui';
import { Sparkles, AlertCircle, CheckCircle, Mail, ArrowLeft } from 'lucide-react';

export default function ForgotPasswordPage() {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [email, setEmail] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const res = await fetch('/api/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });

            const data = await res.json();

            if (!res.ok) {
                setError(data.error || 'Failed to send reset email');
            } else {
                setSuccess(true);
            }
        } catch {
            setError('Something went wrong. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4">
            <div className="w-full max-w-md">
                <Card variant="glass" className="p-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="text-center mb-8">
                        <Link href="/" className="inline-flex items-center gap-2 text-xl font-bold mb-6 hover:opacity-80 transition-opacity">
                            <div className="flex items-center justify-center w-8 h-8 bg-gradient-to-br from-primary to-secondary rounded-lg text-white">
                                <Sparkles size={16} fill="currentColor" />
                            </div>
                            <span className="text-foreground">MangaLab</span>
                        </Link>

                        {success ? (
                            <>
                                <div className="flex justify-center mb-4">
                                    <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center">
                                        <Mail size={32} className="text-green-500" />
                                    </div>
                                </div>
                                <h1 className="text-2xl font-bold mb-2">Check your email</h1>
                                <p className="text-sm text-muted-foreground">
                                    If an account exists with <strong className="text-foreground">{email}</strong>,
                                    we&apos;ve sent a password reset link.
                                </p>
                            </>
                        ) : (
                            <>
                                <h1 className="text-2xl font-bold mb-2">Forgot password?</h1>
                                <p className="text-sm text-muted-foreground">
                                    No worries! Enter your email and we&apos;ll send you a reset link.
                                </p>
                            </>
                        )}
                    </div>

                    {success ? (
                        <div className="space-y-4">
                            <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
                                <div className="flex items-start gap-3">
                                    <CheckCircle size={20} className="text-green-500 mt-0.5" />
                                    <div className="text-sm">
                                        <p className="text-foreground font-medium">Email sent!</p>
                                        <p className="text-muted-foreground mt-1">
                                            Check your inbox and spam folder. The link expires in 1 hour.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <Link href="/login">
                                <Button variant="secondary" className="w-full" icon={<ArrowLeft size={16} />}>
                                    Back to login
                                </Button>
                            </Link>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                            {error && (
                                <div className="flex items-center gap-2 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                                    <AlertCircle size={16} />
                                    {error}
                                </div>
                            )}

                            <Input
                                label="Email"
                                type="email"
                                placeholder="you@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                                autoFocus
                            />

                            <Button
                                type="submit"
                                variant="primary"
                                className="w-full"
                                isLoading={isLoading}
                            >
                                Send reset link
                            </Button>

                            <Link href="/login" className="text-center">
                                <Button variant="ghost" className="w-full text-muted-foreground" icon={<ArrowLeft size={16} />}>
                                    Back to login
                                </Button>
                            </Link>
                        </form>
                    )}
                </Card>
            </div>
        </div>
    );
}
