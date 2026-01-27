import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { GET } from './route';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        series: {
            findFirst: vi.fn(),
        },
    },
}));

const requireSessionMock = vi.mocked(requireSession);
const prismaMock = vi.mocked(prisma, { deep: true });

describe('series detail route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 404 when series is missing', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.series.findFirst.mockResolvedValue(null);

        const request = new NextRequest('http://localhost/api/series/series-1');
        const response = await GET(request, { params: Promise.resolve({ id: 'series-1' }) });

        expect(response.status).toBe(404);
    });

    it('returns series detail when found', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.series.findFirst.mockResolvedValue({
            id: 'series-1',
            name: 'Series',
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
            seriesCharacters: [],
            referenceAssets: [],
        });

        const request = new NextRequest('http://localhost/api/series/series-1');
        const response = await GET(request, { params: Promise.resolve({ id: 'series-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.series.id).toBe('series-1');
        expect(data.series.characters).toEqual([]);
    });
});
