'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button, Input, Card } from '@/components/ui';
import { Sparkles, AlertCircle, CheckCircle, Lock, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCsrfToken } from '@/hooks/useCsrfToken';

function ResetPasswordContent() {
    const t = useTranslations('auth.resetPassword');
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get('token');
    const { token: csrfToken } = useCsrfToken();

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [formData, setFormData] = useState({
        password: '',
        confirmPassword: '',
    });

    useEffect(() => {
        if (!token) {
            setError(t('errorToken'));
        }
    }, [token, t]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (formData.password !== formData.confirmPassword) {
            setError(t('settings.security.passwordMismatch', { ns: 'common' })); // Fallback if not in resetPassword
            // Let's use the local ones or setting ones
            setError(t('errorReset')); // Basic error
            return;
        }

        if (formData.password.length < 8) {
            setError(t('passwordHint'));
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            if (!csrfToken) {
                setError(t('errorGeneric'));
                setIsLoading(false);
                return;
            }

            const res = await fetch('/api/auth/reset-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({
                    token,
                    password: formData.password,
                    confirmPassword: formData.confirmPassword,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setError(data.error || t('errorReset'));
            } else {
                setSuccess(true);
                // Redirect to login after 3 seconds
                setTimeout(() => router.push('/login'), 3000);
            }
        } catch {
            setError(t('errorGeneric'));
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
                                        <CheckCircle size={32} className="text-green-500" />
                                    </div>
                                </div>
                                <h1 className="text-2xl font-bold mb-2">{t('successTitle')}</h1>
                                <p className="text-sm text-muted-foreground">
                                    {t('successSubtitle')}
                                </p>
                            </>
                        ) : (
                            <>
                                <div className="flex justify-center mb-4">
                                    <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
                                        <Lock size={32} className="text-primary" />
                                    </div>
                                </div>
                                <h1 className="text-2xl font-bold mb-2">{t('title')}</h1>
                                <p className="text-sm text-muted-foreground">
                                    {t('subtitle')}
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
                                        <p className="text-foreground font-medium">{t('successTitle')}</p>
                                        <p className="text-muted-foreground mt-1">
                                            {t('successSubtitle')}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <Link href="/login">
                                <Button variant="primary" className="w-full">
                                    {t('backToLogin')}
                                </Button>
                            </Link>
                        </div>
                    ) : !token ? (
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                                <AlertCircle size={16} />
                                {error}
                            </div>
                            <Link href="/forgot-password">
                                <Button variant="primary" className="w-full">
                                    {t('auth.login.forgotPassword', { ns: 'common' })}
                                </Button>
                            </Link>
                        </div>
                    ) : (
                        <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
                            <input type="hidden" name="csrfToken" value={csrfToken ?? ''} />
                            {error && (
                                <div className="flex items-center gap-2 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                                    <AlertCircle size={16} />
                                    {error}
                                </div>
                            )}

                            <div className="relative">
                                <Input
                                    label={t('newPassword')}
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    placeholder={t('newPassword')}
                                    value={formData.password}
                                    onChange={handleChange}
                                    required
                                    autoComplete="new-password"
                                />
                                <button
                                    type="button"
                                    className="absolute right-3 top-9 text-muted-foreground hover:text-foreground"
                                    onClick={() => setShowPassword(!showPassword)}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>

                            <Input
                                label={t('confirmPassword')}
                                type={showPassword ? 'text' : 'password'}
                                name="confirmPassword"
                                placeholder={t('confirmPassword')}
                                value={formData.confirmPassword}
                                onChange={handleChange}
                                required
                                autoComplete="new-password"
                            />

                            <p className="text-xs text-muted-foreground">
                                {t('passwordHint')}
                            </p>

                            <Button
                                type="submit"
                                variant="primary"
                                className="w-full"
                                isLoading={isLoading}
                            >
                                {t('resetButton')}
                            </Button>

                            <Link href="/login" className="text-center">
                                <Button variant="ghost" className="w-full text-muted-foreground" icon={<ArrowLeft size={16} />}>
                                    {t('backToLogin')}
                                </Button>
                            </Link>
                        </form>
                    )}
                </Card>
            </div>
        </div>
    );
}

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        }>
            <ResetPasswordContent />
        </Suspense>
    );
}
