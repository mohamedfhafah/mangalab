'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { Button, Input, Card } from '@/components/ui';
import { WelcomeModal } from '@/components/WelcomeModal';
import { Sparkles, AlertCircle, Check } from 'lucide-react';
import { useRecaptcha } from '@/hooks/useRecaptcha';
import { cn } from '@/lib/utils';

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

const passwordRequirements = [
    { regex: /.{8,}/, label: 'At least 8 characters' },
    { regex: /[A-Z]/, label: 'One uppercase letter' },
    { regex: /[a-z]/, label: 'One lowercase letter' },
    { regex: /[0-9]/, label: 'One number' },
    { regex: /[@$!%*?&]/, label: 'One special character (@$!%*?&)' },
];

export default function RegisterPage() {
    const router = useRouter();
    const { executeRecaptcha, isConfigured: captchaConfigured } = useRecaptcha();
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

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setErrors({ ...errors, [e.target.name]: undefined, general: undefined });
    };

    const validateForm = (): boolean => {
        const newErrors: FormErrors = {};

        if (!formData.name.trim()) {
            newErrors.name = 'Name is required';
        }

        if (!formData.email.trim()) {
            newErrors.email = 'Email is required';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = 'Please enter a valid email';
        }

        const passwordValid = passwordRequirements.every(req => req.regex.test(formData.password));
        if (!passwordValid) {
            newErrors.password = 'Password does not meet requirements';
        }

        if (formData.password !== formData.confirmPassword) {
            newErrors.confirmPassword = 'Passwords do not match';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateForm()) return;

        setIsLoading(true);

        try {
            // Execute reCAPTCHA if configured
            let captchaToken: string | null = null;
            if (captchaConfigured) {
                captchaToken = await executeRecaptcha('register');
                if (!captchaToken) {
                    setErrors({ general: 'Security verification failed. Please try again.' });
                    setIsLoading(false);
                    return;
                }
            }

            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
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
                setErrors({ general: data.error || 'Registration failed' });
                return;
            }

            // Show welcome modal instead of auto-login
            setRegisteredUser({ name: formData.name, email: formData.email });
            setShowWelcome(true);
        } catch {
            setErrors({ general: 'Something went wrong. Please try again.' });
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
                            <h1 className="text-2xl font-bold mb-2">Create your account</h1>
                            <p className="text-sm text-muted-foreground">Start transforming your manga today</p>
                        </div>

                        {/* Social Login */}
                        <div className="flex flex-col gap-3 mb-6">
                            <Button variant="secondary" className="w-full relative" onClick={() => handleSocialLogin('google')} disabled={isLoading} icon={<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>}>
                                Continue with Google
                            </Button>
                            <Button variant="secondary" className="w-full" onClick={() => handleSocialLogin('github')} disabled={isLoading} icon={<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" /></svg>}>
                                Continue with GitHub
                            </Button>
                        </div>

                        <div className="relative my-6 text-center text-xs uppercase text-muted-foreground flex items-center gap-4 before:content-[''] before:flex-1 before:h-px before:bg-border after:content-[''] after:flex-1 after:h-px after:bg-border">
                            <span>or continue with email</span>
                        </div>

                        {/* Registration Form */}
                        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                            {errors.general && (
                                <div className="flex items-center gap-2 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                                    <AlertCircle size={16} />
                                    {errors.general}
                                </div>
                            )}

                            <Input label="Full Name" type="text" name="name" placeholder="John Doe" value={formData.name} onChange={handleChange} error={errors.name} required autoComplete="name" />
                            <Input label="Email" type="email" name="email" placeholder="you@example.com" value={formData.email} onChange={handleChange} error={errors.email} required autoComplete="email" />

                            <div className="flex flex-col gap-2">
                                <Input label="Password" type="password" name="password" placeholder="Create a strong password" value={formData.password} onChange={handleChange} error={errors.password} required autoComplete="new-password" />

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

                            <Input label="Confirm Password" type="password" name="confirmPassword" placeholder="Confirm your password" value={formData.confirmPassword} onChange={handleChange} error={errors.confirmPassword} required autoComplete="new-password" />

                            <div className="mt-2 pt-4 border-t border-border">
                                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Optional Information</p>
                                <div className="grid grid-cols-2 gap-4">
                                    <Input label="Age" type="number" name="age" placeholder="Your age" value={formData.age} onChange={handleChange} min={13} max={120} />
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Gender</label>
                                        <select
                                            name="gender"
                                            value={formData.gender}
                                            onChange={handleChange}
                                            className="flex h-10 w-full rounded-md border border-input bg-background/50 px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 backdrop-blur-sm transition-all duration-200"
                                        >
                                            <option value="">Prefer not to say</option>
                                            <option value="MALE">Male</option>
                                            <option value="FEMALE">Female</option>
                                            <option value="OTHER">Other</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <Button type="submit" variant="primary" className="w-full mt-2" isLoading={isLoading}>
                                Create Account
                            </Button>

                            <p className="text-xs text-center text-muted-foreground mt-2">
                                By creating an account, you agree to our{' '}
                                <Link href="/terms" className="text-primary hover:underline">Terms of Service</Link>
                                {' '}and{' '}
                                <Link href="/privacy" className="text-primary hover:underline">Privacy Policy</Link>
                            </p>
                        </form>

                        <p className="text-center text-sm text-muted-foreground mt-6 pt-4 border-t border-border">
                            Already have an account?{' '}
                            <Link href="/login" className="text-primary hover:underline font-medium">
                                Sign in
                            </Link>
                        </p>
                    </Card>
                </div>
            </div>
        </>
    );
}
