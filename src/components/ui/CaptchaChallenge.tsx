'use client';

import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { cn } from '@/lib/utils';

// reCAPTCHA v3 site key from environment
const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

interface CaptchaChallengeProps {
    onVerify: (token: string) => void;
    onError?: (error: string) => void;
    action?: string;
}

declare global {
    interface Window {
        grecaptcha: {
            ready: (callback: () => void) => void;
            execute: (siteKey: string, options: { action: string }) => Promise<string>;
        };
    }
}

export default function CaptchaChallenge({
    onVerify,
    onError,
    action = 'submit'
}: CaptchaChallengeProps) {
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Load reCAPTCHA script
    useEffect(() => {
        if (!SITE_KEY) {
            setError('reCAPTCHA not configured');
            setIsLoading(false);
            return;
        }

        // Check if already loaded
        if (window.grecaptcha) {
            setIsLoading(false);
            return;
        }

        const script = document.createElement('script');
        script.src = `https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`;
        script.async = true;
        script.defer = true;

        script.onload = () => {
            setIsLoading(false);
        };

        script.onerror = () => {
            setError('Failed to load reCAPTCHA');
            setIsLoading(false);
        };

        document.head.appendChild(script);

        return () => {
            // Cleanup script if component unmounts
            const existingScript = document.querySelector(
                `script[src*="recaptcha"]`
            );
            if (existingScript) {
                existingScript.remove();
            }
        };
    }, []);

    const executeCaptcha = useCallback(async () => {
        if (!SITE_KEY || !window.grecaptcha) {
            onError?.('reCAPTCHA not available');
            return;
        }

        try {
            setIsLoading(true);
            setError(null);

            window.grecaptcha.ready(async () => {
                try {
                    const token = await window.grecaptcha.execute(SITE_KEY, {
                        action
                    });
                    onVerify(token);
                } catch (err) {
                    const errorMessage = err instanceof Error ? err.message : 'Verification failed';
                    setError(errorMessage);
                    onError?.(errorMessage);
                } finally {
                    setIsLoading(false);
                }
            });
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Verification failed';
            setError(errorMessage);
            onError?.(errorMessage);
            setIsLoading(false);
        }
    }, [action, onVerify, onError]);

    return (
        <div className="flex justify-center p-4">
            <Card className="w-full max-w-sm p-6 flex flex-col items-center text-center space-y-4 border-l-4 border-l-blue-500">
                <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-full flex items-center justify-center">
                    <ShieldCheck size={24} />
                </div>

                <div>
                    <h3 className="text-lg font-bold">Vérification de sécurité</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Nous devons vérifier que vous n&apos;êtes pas un robot avant de continuer.
                    </p>
                </div>

                {error && (
                    <div className="w-full p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm flex items-center justify-center gap-2">
                        <AlertCircle size={16} />
                        {error}
                    </div>
                )}

                <Button
                    onClick={executeCaptcha}
                    disabled={isLoading}
                    className="w-full"
                    variant="primary"
                    isLoading={isLoading}
                >
                    {isLoading ? 'Vérification en cours...' : 'Vérifier'}
                </Button>

                <p className="text-xs text-muted-foreground mt-4">
                    Protégé par reCAPTCHA.
                    <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors mx-1">
                        Confidentialité
                    </a>
                    {' • '}
                    <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors mx-1">
                        Conditions
                    </a>
                </p>
            </Card>
        </div>
    );
}
