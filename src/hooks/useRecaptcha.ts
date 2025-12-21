'use client';

import { useCallback, useEffect, useState } from 'react';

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
        // Skip if no site key configured
        if (!RECAPTCHA_SITE_KEY) {
            console.warn('RECAPTCHA_SITE_KEY not configured');
            setLoading(false);
            return;
        }

        // Check if already loaded
        if (window.grecaptcha) {
            setLoaded(true);
            setLoading(false);
            return;
        }

        // Load reCAPTCHA script
        const script = document.createElement('script');
        script.id = 'recaptcha-script';
        script.src = `https://www.google.com/recaptcha/api.js?render=${RECAPTCHA_SITE_KEY}`;
        script.async = true;
        script.defer = true;

        script.onload = () => {
            window.grecaptcha.ready(() => {
                setLoaded(true);
                setLoading(false);
            });
        };

        script.onerror = () => {
            console.error('Failed to load reCAPTCHA');
            setLoading(false);
        };

        document.head.appendChild(script);

        // Cleanup on unmount - remove script and badge
        return () => {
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
            console.warn('RECAPTCHA not configured, skipping');
            return null;
        }

        if (!loaded || !window.grecaptcha) {
            console.warn('reCAPTCHA not loaded yet');
            return null;
        }

        try {
            const token = await window.grecaptcha.execute(RECAPTCHA_SITE_KEY, { action });
            return token;
        } catch (error) {
            console.error('reCAPTCHA execution failed:', error);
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
