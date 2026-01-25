import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const requireSessionMock = vi.hoisted(() => vi.fn());
const prismaMock = vi.hoisted(() => ({
    usageLog: {
        findFirst: vi.fn(),
    },
}));

vi.mock('@/lib/api/guards', () => ({
    requireSession: requireSessionMock,
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: prismaMock,
}));

import { GET } from './route';

describe('credits last usage route', () => {
    const baseUser = {
        id: 'user-1',
        name: 'Test User',
        email: 'user@example.com',
        plan: 'FREE',
        credits: 0,
        isUnlimited: false,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 401 when unauthenticated', async () => {
        requireSessionMock.mockResolvedValue({
            response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
        });

        const response = await GET();

        expect(response.status).toBe(401);
    });

    it('returns null when no usage exists', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: baseUser }, userId: 'user-1' });
        prismaMock.usageLog.findFirst.mockResolvedValue(null);

        const response = await GET();
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.lastUsage).toBeNull();
    });

    it('returns latest usage entry', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: baseUser }, userId: 'user-1' });
        prismaMock.usageLog.findFirst.mockResolvedValue({
            action: 'process_project',
            credits: 3,
            createdAt: new Date('2025-01-02T10:00:00Z'),
            projectId: 'project-1',
            project: { name: 'Project One' },
        });

        const response = await GET();
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.lastUsage).toEqual({
            action: 'process_project',
            credits: 3,
            createdAt: '2025-01-02T10:00:00.000Z',
            projectId: 'project-1',
            projectName: 'Project One',
        });

        expect(prismaMock.usageLog.findFirst).toHaveBeenCalledWith(expect.objectContaining({
            where: {
                userId: 'user-1',
                success: true,
                credits: { gt: 0 },
            },
            orderBy: { createdAt: 'desc' },
        }));
    });
});
