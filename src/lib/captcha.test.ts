import { describe, it, expect } from 'vitest';
import { verifyCaptcha } from './captcha';

/**
 * CAPTCHA Verification Tests
 * 
 * Note: The RECAPTCHA_SECRET_KEY is read at module load time,
 * so we test the behavior based on the current environment state.
 * In development/test environment, this is typically not set,
 * which means verification is skipped and returns success.
 */
describe('CAPTCHA Verification', () => {
    describe('verifyCaptcha', () => {
        it('should return success when secret key not configured (dev mode)', async () => {
            // In test environment, RECAPTCHA_SECRET_KEY is typically not set
            // So verification should be skipped
            const result = await verifyCaptcha('test-token');
            expect(result.success).toBe(true);
            expect(result.score).toBe(1);
        });

        it('should return correct structure', async () => {
            const result = await verifyCaptcha('any-token');

            expect(result).toHaveProperty('success');
            expect(result).toHaveProperty('score');
            expect(typeof result.success).toBe('boolean');
            expect(typeof result.score).toBe('number');
        });

        it('should handle empty token', async () => {
            const result = await verifyCaptcha('');
            expect(result).toHaveProperty('success');
            expect(result).toHaveProperty('score');
        });
    });
});

/**
 * Note: Full integration tests for CAPTCHA with actual verification
 * require setting up RECAPTCHA_SECRET_KEY before the module loads.
 * This is typically done in CI/CD environments or with module mocking.
 */
