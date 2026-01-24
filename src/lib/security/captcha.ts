import 'server-only';

/**
 * Server-side reCAPTCHA v3 verification
 */

import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('captcha');
const RECAPTCHA_SECRET_KEY = process.env.RECAPTCHA_SECRET_KEY;
const RECAPTCHA_VERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';

// Minimum score to pass verification (0.0 - 1.0)
const MIN_SCORE = 0.5;

export interface CaptchaVerificationResult {
    success: boolean;
    score: number;
    action?: string;
    errorCodes?: string[];
}

/**
 * Verify a reCAPTCHA token on the server side
 */
export async function verifyCaptcha(token: string): Promise<CaptchaVerificationResult> {
    if (!RECAPTCHA_SECRET_KEY) {
        logger.warn('RECAPTCHA_SECRET_KEY not configured, skipping verification');
        return { success: true, score: 1.0 };
    }

    try {
        const response = await fetch(RECAPTCHA_VERIFY_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                secret: RECAPTCHA_SECRET_KEY,
                response: token,
            }),
        });

        const data = await response.json();

        return {
            success: data.success && (data.score ?? 1.0) >= MIN_SCORE,
            score: data.score ?? 0,
            action: data.action,
            errorCodes: data['error-codes'],
        };
    } catch (error) {
        logger.error('CAPTCHA verification failed', error);
        return {
            success: false,
            score: 0,
            errorCodes: ['verification-failed'],
        };
    }
}

/**
 * Check if CAPTCHA is required based on suspicious activity detection
 */
export function isCaptchaRequired(suspicious: boolean, previousCaptchaVerified?: boolean): boolean {
    if (previousCaptchaVerified) {
        return false;
    }
    return suspicious;
}
