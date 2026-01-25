'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { Button, Input, Card } from '@/components/ui';
import { WelcomeModal } from '@/components/onboarding/WelcomeModal';
import { Sparkles, AlertCircle, Check, Github, Loader2 } from 'lucide-react';
import { useRecaptcha } from '@/hooks/useRecaptcha';
import { cn } from '@/lib/utils';
import { useCsrfToken } from '@/hooks/useCsrfToken';

interface FormData {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    age: string;
    gender: string;
}

interface FormErrors {
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    general?: string;
}

import { useTranslations } from 'next-intl';

export default function RegisterPage() {
    const t = useTranslations('auth.register');
    const tFooter = useTranslations('footer');
    const router = useRouter();
    const { executeRecaptcha, isConfigured: captchaConfigured } = useRecaptcha();
    const { token: csrfToken } = useCsrfToken();
    const [isLoading, setIsLoading] = useState(false);
    const [errors, setErrors] = useState<FormErrors>({});
    const [showWelcome, setShowWelcome] = useState(false);
    const [registeredUser, setRegisteredUser] = useState<{ name: string; email: string } | null>(null);
    const [formData, setFormData] = useState<FormData>({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        age: '',
        gender: '',
    });

    const passwordRequirements = [
        { regex: /.{8,}/, label: t('passwordRequirements.length') },
        { regex: /[A-Z]/, label: t('passwordRequirements.uppercase') },
        { regex: /[a-z]/, label: t('passwordRequirements.lowercase') },
        { regex: /[0-9]/, label: t('passwordRequirements.number') },
        { regex: /[@$!%*?&]/, label: t('passwordRequirements.special') },
    ];

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setErrors({ ...errors, [e.target.name]: undefined, general: undefined });
    };

    const validateForm = (): boolean => {
        const newErrors: FormErrors = {};

        if (!formData.name.trim()) {
            newErrors.name = t('errorName');
        }

        if (!formData.email.trim()) {
            newErrors.email = t('errorEmail');
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = t('errorEmail');
        }

        const passwordValid = passwordRequirements.every(req => req.regex.test(formData.password));
        if (!passwordValid) {
            newErrors.password = t('errorPassword');
        }

        if (formData.password !== formData.confirmPassword) {
            newErrors.confirmPassword = t('errorMismatch');
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateForm()) return;

        setIsLoading(true);

        try {
            if (!csrfToken) {
                setErrors({ general: t('errorGeneral') });
                setIsLoading(false);
                return;
            }

            // Execute reCAPTCHA if configured
            let captchaToken: string | null = null;
            if (captchaConfigured) {
                captchaToken = await executeRecaptcha('register');
                if (!captchaToken) {
                    setErrors({ general: t('errorCaptcha') });
                    setIsLoading(false);
                    return;
                }
            }

            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify({
                    name: formData.name,
                    email: formData.email,
                    password: formData.password,
                    age: formData.age ? parseInt(formData.age) : null,
                    gender: formData.gender || null,
                    captchaToken,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                setErrors({ general: data.error || t('errorGeneral') });
                return;
            }

            // Show welcome modal instead of auto-login
            setRegisteredUser({ name: formData.name, email: formData.email });
            setShowWelcome(true);
        } catch {
            setErrors({ general: t('errorGeneral') });
        } finally {
            setIsLoading(false);
        }
    };

    const handleWelcomeClose = async () => {
        setShowWelcome(false);
        // Auto sign in after closing modal
        const result = await signIn('credentials', {
            email: formData.email,
            password: formData.password,
            redirect: false,
        });
        if (!result?.error) {
            router.push('/dashboard');
            router.refresh();
        }
    };

    const handleSocialLogin = async (provider: 'google' | 'github') => {
        setIsLoading(true);
        await signIn(provider, { callbackUrl: '/dashboard' });
    };

    const getPasswordStrength = () => {
        const passed = passwordRequirements.filter(req => req.regex.test(formData.password)).length;
        return (passed / passwordRequirements.length) * 100;
    };

    const strength = getPasswordStrength();

    return (
        <>
            {/* Welcome Modal */}
            <WelcomeModal
                isOpen={showWelcome}
                onClose={handleWelcomeClose}
                userName={registeredUser?.name || ''}
                userEmail={registeredUser?.email || ''}
            />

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
                            <Button variant="secondary" className="w-full relative" onClick={() => handleSocialLogin('google')} disabled={isLoading}>
                                <span className="mr-2">G</span>
                                {t('google')}
                            </Button>
                            <Button variant="secondary" className="w-full" onClick={() => handleSocialLogin('github')} disabled={isLoading}>
                                <Github className="mr-2 w-4 h-4" />
                                {t('github')}
                            </Button>
                        </div>

                        <div className="relative my-6 text-center text-xs uppercase text-muted-foreground flex items-center gap-4 before:content-[''] before:flex-1 before:h-px before:bg-border after:content-[''] after:flex-1 after:h-px after:bg-border">
                            <span>{t('emailSeparator')}</span>
                        </div>

                        {/* Registration Form */}
                        <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
                            <input type="hidden" name="csrfToken" value={csrfToken ?? ''} />
                            {errors.general && (
                                <div className="flex items-center gap-2 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                                    <AlertCircle size={16} />
                                    {errors.general}
                                </div>
                            )}

                            <Input label={t('name')} type="text" name="name" placeholder="John Doe" value={formData.name} onChange={handleChange} error={errors.name} required autoComplete="name" />
                            <Input label={t('email')} type="email" name="email" placeholder="you@example.com" value={formData.email} onChange={handleChange} error={errors.email} required autoComplete="email" />

                            <div className="flex flex-col gap-2">
                                <Input label={t('password')} type="password" name="password" placeholder="Create a strong password" value={formData.password} onChange={handleChange} error={errors.password} required autoComplete="new-password" />

                                {formData.password && (
                                    <div className="space-y-2 mt-1">
                                        <div className="h-1 w-full bg-secondary/20 rounded-full overflow-hidden">
                                            <div
                                                className={cn("h-full transition-all duration-300",
                                                    strength < 40 ? "bg-destructive w-1/3" :
                                                        strength < 80 ? "bg-yellow-500 w-2/3" :
                                                            "bg-green-500 w-full"
                                                )}
                                            />
                                        </div>
                                        <ul className="space-y-1">
                                            {passwordRequirements.map((req, i) => {
                                                const isMet = req.regex.test(formData.password);
                                                return (
                                                    <li key={i} className={cn("text-xs flex items-center gap-1.5 transition-colors", isMet ? "text-green-500" : "text-muted-foreground")}>
                                                        {isMet ? <Check size={12} /> : <div className="w-3 h-3 rounded-full border border-current opacity-50" />}
                                                        {req.label}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}
                            </div>

                            <Input label={t('confirmPassword')} type="password" name="confirmPassword" placeholder="Confirm your password" value={formData.confirmPassword} onChange={handleChange} error={errors.confirmPassword} required autoComplete="new-password" />

                            <div className="mt-2 pt-4 border-t border-border">
                                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">{t('optionalInfo')}</p>
                                <div className="grid grid-cols-2 gap-4">
                                    <Input label={t('age')} type="number" name="age" placeholder="Your age" value={formData.age} onChange={handleChange} min={13} max={120} />
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">{t('gender')}</label>
                                        <select
                                            name="gender"
                                            value={formData.gender}
                                            onChange={handleChange}
                                            className="flex h-10 w-full rounded-md border border-input bg-background/50 px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 backdrop-blur-sm transition-all duration-200"
                                        >
                                            <option value="">{t('genderPlaceholder')}</option>
                                            <option value="MALE">{t('genderMale')}</option>
                                            <option value="FEMALE">{t('genderFemale')}</option>
                                            <option value="OTHER">{t('genderOther')}</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <Button type="submit" variant="primary" className="w-full mt-2" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                {t('createAccount')}
                            </Button>

                            <p className="text-xs text-center text-muted-foreground mt-2">
                                {t('termsPrefix')}{' '}
                                <Link href="/terms" className="text-primary hover:underline">{tFooter('terms')}</Link>
                                {' '}{t('termsAnd')}{' '}
                                <Link href="/privacy" className="text-primary hover:underline">{tFooter('privacy')}</Link>
                            </p>
                        </form>

                        <p className="text-center text-sm text-muted-foreground mt-6 pt-4 border-t border-border">
                            {t('hasAccount')}{' '}
                            <Link href="/login" className="text-primary hover:underline font-medium">
                                {t('login')}
                            </Link>
                        </p>
                    </Card>
                </div>
            </div>
        </>
    );
}
