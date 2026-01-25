import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => vi.fn());
const prismaMock = vi.hoisted(() => ({
    user: {
        findUnique: vi.fn(),
    },
    project: {
        findMany: vi.fn(),
    },
    usageLog: {
        findMany: vi.fn(),
    },
    processedPayment: {
        findMany: vi.fn(),
    },
}));

vi.mock('@/lib/auth', () => ({
    auth: authMock,
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

import { GET } from './route';

describe('credits history route', () => {
    const baseUser = {
        id: 'user-1',
        name: 'Test User',
        email: 'user@example.com',
        plan: 'PRO',
        credits: 42,
        isUnlimited: false,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 401 when unauthenticated', async () => {
        authMock.mockResolvedValue(null);

        const response = await GET();

        expect(response.status).toBe(401);
    });

    it('returns ledger and usage totals from logs', async () => {
        authMock.mockResolvedValue({ user: baseUser });

        prismaMock.user.findUnique.mockResolvedValue({
            credits: 42,
            plan: 'PRO',
            isUnlimited: false,
        });

        prismaMock.project.findMany.mockResolvedValue([
            {
                id: 'project-1',
                name: 'Project Alpha',
                status: 'COMPLETED',
                colorStyle: 'ANIME',
                targetLang: 'en',
                resolution: 'HD',
                aiModel: 'FLASH',
                doColorize: true,
                doTranslate: false,
                totalPages: 2,
                processedPages: 2,
                createdAt: new Date('2025-01-01T00:00:00Z'),
                updatedAt: new Date('2025-01-02T00:00:00Z'),
                pages: [
                    {
                        id: 'page-1',
                        pageNumber: 1,
                        status: 'COMPLETED',
                        processedAt: new Date('2025-01-01T00:00:00Z'),
                    },
                    {
                        id: 'page-2',
                        pageNumber: 2,
                        status: 'COMPLETED',
                        processedAt: new Date('2025-01-02T00:00:00Z'),
                    },
                ],
            },
        ]);

        prismaMock.usageLog.findMany.mockResolvedValue([
            {
                id: 'log-1',
                action: 'process_project',
                endpoint: 'process',
                credits: 2,
                projectId: 'project-1',
                createdAt: new Date('2025-01-02T10:00:00Z'),
            },
            {
                id: 'log-2',
                action: 'process_project',
                endpoint: 'process',
                credits: 3,
                projectId: 'project-1',
                createdAt: new Date('2025-01-01T10:00:00Z'),
            },
        ]);

        prismaMock.processedPayment.findMany.mockResolvedValue([
            {
                id: 'pay-1',
                creditsAdded: 10,
                type: 'CREDIT_PACK',
                processedAt: new Date('2025-01-03T10:00:00Z'),
            },
        ]);

        const response = await GET();
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.summary.totalCreditsUsed).toBe(5);
        expect(body.projects[0].creditsUsed).toBe(5);
        expect(body.ledger).toHaveLength(3);
        expect(body.ledger[0].kind).toBe('ADDITION');
        expect(body.ledger[1].projectName).toBe('Project Alpha');
    });
});
