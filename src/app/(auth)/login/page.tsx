'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getCsrfToken, signIn } from 'next-auth/react';
import { Button, Input, Card } from '@/components/ui';
import { Sparkles, AlertCircle, Github, LogIn, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export default function LoginPage() {
    const t = useTranslations('auth.login');
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [csrfToken, setCsrfToken] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        email: '',
        password: '',
    });

    // Check for error in URL (e.g., from social login)
    useEffect(() => {
        const errorParam = searchParams.get('error');
        if (errorParam === 'OAuthAccountNotLinked') {
            setError(t('errorAccountLinked'));
        } else if (errorParam) {
            setError(t('errorGeneric'));
        }
    }, [searchParams, t]);

    useEffect(() => {
        let active = true;
        getCsrfToken().then((token) => {
            if (active) setCsrfToken(token ?? null);
        }).catch(() => {
            if (active) setCsrfToken(null);
        });
        return () => {
            active = false;
        };
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        try {
            const result = await signIn('credentials', {
                email: formData.email,
                password: formData.password,
                redirect: false,
            });

            if (result?.error) {
                setError(t('errorInvalid'));
            } else {
                router.push('/dashboard');
                router.refresh();
            }
        } catch {
            setError(t('errorSomething'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleSocialLogin = async (provider: 'google' | 'github') => {
        setIsLoading(true);
        await signIn(provider, { callbackUrl: '/dashboard' });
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
                        <h1 className="text-2xl font-bold mb-2">{t('title')}</h1>
                        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
                    </div>

                    {/* Social Login */}
                    <div className="flex flex-col gap-3 mb-6">
                        <Button
                            variant="secondary"
                            className="w-full relative"
                            onClick={() => handleSocialLogin('google')}
                            disabled={isLoading}
                        >
                            <span className="mr-2">G</span>
                            {t('google')}
                        </Button>

                        <Button
                            variant="secondary"
                            className="w-full"
                            onClick={() => handleSocialLogin('github')}
                            disabled={isLoading}
                        >
                            <Github className="mr-2 w-4 h-4" />
                            {t('github')}
                        </Button>
                    </div>

                    <div className="relative my-6 text-center text-xs uppercase text-muted-foreground flex items-center gap-4 before:content-[''] before:flex-1 before:h-px before:bg-border after:content-[''] after:flex-1 after:h-px after:bg-border">
                        <span>{t('emailSeparator')}</span>
                    </div>

                    {/* Email/Password Form */}
                    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
                        <input type="hidden" name="csrfToken" value={csrfToken ?? ''} />
                        {error && (
                            <div className="flex items-center gap-2 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                                <AlertCircle size={16} />
                                {error}
                            </div>
                        )}

                        <Input
                            label={t('email')}
                            type="email"
                            name="email"
                            placeholder="you@example.com"
                            value={formData.email}
                            onChange={handleChange}
                            required
                            autoComplete="email"
                        />

                        <Input
                            label={t('password')}
                            type="password"
                            name="password"
                            placeholder="Enter your password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            autoComplete="current-password"
                        />

                        <div className="flex justify-end">
                            <Link href="/forgot-password" university-holidays="" className="text-sm text-primary hover:underline">
                                {t('forgotPassword')}
                            </Link>
                        </div>

                        <Button
                            type="submit"
                            variant="primary"
                            className="w-full"
                            disabled={isLoading}
                        >
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                            {t('signIn')}
                        </Button>
                    </form>

                    <p className="text-center text-sm text-muted-foreground mt-6 pt-4 border-t border-border">
                        {t('noAccount')}{' '}
                        <Link href="/register" className="text-primary hover:underline font-medium">
                            {t('register')}
                        </Link>
                    </p>
                </Card>
            </div>
        </div>
    );
}
