import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const originalEnv = {
    RECAPTCHA_SECRET_KEY: process.env.RECAPTCHA_SECRET_KEY,
};

function restoreEnv() {
    if (originalEnv.RECAPTCHA_SECRET_KEY === undefined) {
        delete process.env.RECAPTCHA_SECRET_KEY;
    } else {
        process.env.RECAPTCHA_SECRET_KEY = originalEnv.RECAPTCHA_SECRET_KEY;
    }
}

async function loadCaptcha() {
    vi.resetModules();
    return import('./captcha');
}

describe('captcha', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        restoreEnv();
    });

    afterEach(() => {
        restoreEnv();
        vi.unstubAllGlobals();
    });

    it('skips verification when secret key is missing', async () => {
        delete process.env.RECAPTCHA_SECRET_KEY;
        const { verifyCaptcha } = await loadCaptcha();
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const result = await verifyCaptcha('token');

        expect(result).toEqual({ success: true, score: 1 });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('verifies captcha tokens via the API', async () => {
        process.env.RECAPTCHA_SECRET_KEY = 'secret';
        const fetchMock = vi.fn().mockResolvedValue({
            json: vi.fn().mockResolvedValue({
                success: true,
                score: 0.9,
                action: 'signup',
                'error-codes': ['ok'],
            }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const { verifyCaptcha } = await loadCaptcha();
        const result = await verifyCaptcha('token');

        expect(fetchMock).toHaveBeenCalledWith(
            'https://www.google.com/recaptcha/api/siteverify',
            expect.objectContaining({ method: 'POST' })
        );
        expect(result.success).toBe(true);
        expect(result.score).toBe(0.9);
        expect(result.action).toBe('signup');
        expect(result.errorCodes).toEqual(['ok']);
    });

    it('fails verification when score is below the threshold', async () => {
        process.env.RECAPTCHA_SECRET_KEY = 'secret';
        const fetchMock = vi.fn().mockResolvedValue({
            json: vi.fn().mockResolvedValue({
                success: true,
                score: 0.1,
            }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const { verifyCaptcha } = await loadCaptcha();
        const result = await verifyCaptcha('token');

        expect(result.success).toBe(false);
        expect(result.score).toBe(0.1);
    });

    it('defaults score values when missing in response', async () => {
        process.env.RECAPTCHA_SECRET_KEY = 'secret';
        const fetchMock = vi.fn().mockResolvedValue({
            json: vi.fn().mockResolvedValue({
                success: true,
            }),
        });
        vi.stubGlobal('fetch', fetchMock);

        const { verifyCaptcha } = await loadCaptcha();
        const result = await verifyCaptcha('token');

        expect(result.success).toBe(true);
        expect(result.score).toBe(0);
    });

    it('handles verification errors gracefully', async () => {
        process.env.RECAPTCHA_SECRET_KEY = 'secret';
        const fetchMock = vi.fn().mockRejectedValue(new Error('network'));
        vi.stubGlobal('fetch', fetchMock);

        const { verifyCaptcha } = await loadCaptcha();
        const result = await verifyCaptcha('token');

        expect(result.success).toBe(false);
        expect(result.score).toBe(0);
        expect(result.errorCodes).toEqual(['verification-failed']);
    });

    it('determines when captcha is required', async () => {
        const { isCaptchaRequired } = await loadCaptcha();

        expect(isCaptchaRequired(true)).toBe(true);
        expect(isCaptchaRequired(false)).toBe(false);
        expect(isCaptchaRequired(true, true)).toBe(false);
    });
});
