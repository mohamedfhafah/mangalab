'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, Button } from '@/components/ui';
import { CheckCircle2, XCircle, Loader2, Sparkles } from 'lucide-react';

export default function VerifyEmailPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get('token');

    const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (!token) {
            setStatus('error');
            setMessage('No verification token provided');
            return;
        }

        async function verifyEmail() {
            try {
                const res = await fetch(`/api/auth/verify-email?token=${token}`);
                const data = await res.json();

                if (res.ok) {
                    setStatus('success');
                    setMessage(data.message);
                } else {
                    setStatus('error');
                    setMessage(data.error || 'Verification failed');
                }
            } catch {
                setStatus('error');
                setMessage('Something went wrong. Please try again.');
            }
        }

        verifyEmail();
    }, [token]);

    return (
        <div className="min-h-screen flex items-center justify-center p-4">
            <Card variant="glass" className="p-8 max-w-md w-full text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
                {status === 'loading' && (
                    <>
                        <Loader2 className="w-16 h-16 mx-auto text-primary animate-spin mb-6" />
                        <h1 className="text-2xl font-bold mb-2">Verifying your email...</h1>
                        <p className="text-muted-foreground">Please wait a moment</p>
                    </>
                )}

                {status === 'success' && (
                    <>
                        <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-green-500/10 flex items-center justify-center">
                            <CheckCircle2 className="w-12 h-12 text-green-500" />
                        </div>
                        <h1 className="text-2xl font-bold mb-2">Email Verified! 🎉</h1>
                        <p className="text-muted-foreground mb-2">{message}</p>
                        <div className="flex items-center justify-center gap-2 text-primary font-semibold mb-6">
                            <Sparkles className="w-5 h-5" />
                            <span>+3 Free Credits Added</span>
                            <Sparkles className="w-5 h-5" />
                        </div>
                        <Button
                            variant="primary"
                            className="w-full"
                            onClick={() => router.push('/login')}
                        >
                            Continue to Login
                        </Button>
                    </>
                )}

                {status === 'error' && (
                    <>
                        <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-500/10 flex items-center justify-center">
                            <XCircle className="w-12 h-12 text-red-500" />
                        </div>
                        <h1 className="text-2xl font-bold mb-2">Verification Failed</h1>
                        <p className="text-muted-foreground mb-6">{message}</p>
                        <div className="space-y-3">
                            <Link href="/login">
                                <Button variant="primary" className="w-full">
                                    Go to Login
                                </Button>
                            </Link>
                            <p className="text-sm text-muted-foreground">
                                Need a new verification link?{' '}
                                <Link href="/resend-verification" className="text-primary hover:underline">
                                    Resend email
                                </Link>
                            </p>
                        </div>
                    </>
                )}
            </Card>
        </div>
    );
}
