'use client';

import { useCallback, useEffect, useState } from 'react';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('recaptcha');

const RECAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

declare global {
    interface Window {
        grecaptcha: {
            ready: (callback: () => void) => void;
            execute: (siteKey: string, options: { action: string }) => Promise<string>;
        };
    }
}

/**
 * Hook to use reCAPTCHA v3 in forms
 * 
 * Usage:
 * const { executeRecaptcha, loading } = useRecaptcha();
 * 
 * const handleSubmit = async () => {
 *   const token = await executeRecaptcha('login');
 *   // Send token to backend
 * };
 */
export function useRecaptcha() {
    const [loaded, setLoaded] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        const schedule = (fn: () => void) => {
            queueMicrotask(() => {
                if (!cancelled) {
                    fn();
                }
            });
        };

        // Skip if no site key configured
        if (!RECAPTCHA_SITE_KEY) {
            logger.warn('RECAPTCHA_SITE_KEY not configured');
            schedule(() => setLoading(false));
            return () => {
                cancelled = true;
            };
        }

        // Check if already loaded
        if (window.grecaptcha) {
            schedule(() => {
                setLoaded(true);
                setLoading(false);
            });
            return () => {
                cancelled = true;
            };
        }

        // Load reCAPTCHA script
        const script = document.createElement('script');
        script.id = 'recaptcha-script';
        script.src = `https://www.google.com/recaptcha/api.js?render=${RECAPTCHA_SITE_KEY}`;
        script.async = true;
        script.defer = true;

        script.onload = () => {
            window.grecaptcha.ready(() => {
                if (cancelled) return;
                setLoaded(true);
                setLoading(false);
            });
        };

        script.onerror = () => {
            if (cancelled) return;
            logger.error('Failed to load reCAPTCHA');
            setLoading(false);
        };

        document.head.appendChild(script);

        // Cleanup on unmount - remove script and badge
        return () => {
            cancelled = true;
            const existingScript = document.getElementById('recaptcha-script');
            if (existingScript) {
                existingScript.remove();
            }

            // Remove the badge element
            const badge = document.querySelector('.grecaptcha-badge');
            if (badge) {
                badge.remove();
            }
        };
    }, []);

    const executeRecaptcha = useCallback(async (action: string): Promise<string | null> => {
        if (!RECAPTCHA_SITE_KEY) {
            logger.warn('RECAPTCHA not configured, skipping');
            return null;
        }

        if (!loaded || !window.grecaptcha) {
            logger.warn('reCAPTCHA not loaded yet');
            return null;
        }

        try {
            const token = await window.grecaptcha.execute(RECAPTCHA_SITE_KEY, { action });
            return token;
        } catch (error) {
            logger.error('reCAPTCHA execution failed', error);
            return null;
        }
    }, [loaded]);

    return {
        executeRecaptcha,
        loaded,
        loading,
        isConfigured: !!RECAPTCHA_SITE_KEY,
    };
}
