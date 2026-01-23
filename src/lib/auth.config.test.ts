import { describe, it, expect } from 'vitest';
import { authConfig } from './auth.config';

describe('authConfig', () => {
    it('hydrates session user fields from token', async () => {
        const session = { user: { name: 'Test' } } as unknown as { user: Record<string, unknown> };
        const token = {
            id: 'user-1',
            plan: 'PRO',
            credits: 42,
            isUnlimited: false,
            isAdmin: true,
        };

        const callback = authConfig.callbacks?.session;
        if (!callback) throw new Error('session callback not configured');

        const result = await callback({ session, token } as unknown as Parameters<typeof callback>[0]);
        const user = result.user as unknown as Record<string, unknown>;

        expect(user.id).toBe('user-1');
        expect(user.plan).toBe('PRO');
        expect(user.credits).toBe(42);
        expect(user.isUnlimited).toBe(false);
        expect(user.isAdmin).toBe(true);
    });
});
