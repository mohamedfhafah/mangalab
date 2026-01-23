import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prismaClientMock = vi.hoisted(() =>
    vi.fn(function PrismaClient() {
        return { client: true };
    })
);

vi.mock('@prisma/client', () => ({
    PrismaClient: prismaClientMock,
}));

describe('prisma', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.resetModules();
        delete (globalThis as { prisma?: unknown }).prisma;
        vi.unstubAllEnvs();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        delete (globalThis as { prisma?: unknown }).prisma;
    });

    it('caches prisma client globally in development', async () => {
        vi.stubEnv('NODE_ENV', 'development');

        const { prisma } = await import('./prisma');

        expect(prismaClientMock).toHaveBeenCalledWith({ log: ['error', 'warn'] });
        expect((globalThis as { prisma?: unknown }).prisma).toBe(prisma);
    });

    it('does not cache prisma client globally in production', async () => {
        vi.stubEnv('NODE_ENV', 'production');

        await import('./prisma');

        expect(prismaClientMock).toHaveBeenCalledWith({ log: ['error'] });
        expect((globalThis as { prisma?: unknown }).prisma).toBeUndefined();
    });
});
