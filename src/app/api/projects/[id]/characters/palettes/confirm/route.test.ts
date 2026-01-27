import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { POST } from './route';
import { requireProject, requireSession } from '@/lib/api/guards';
import { confirmPalette } from '@/lib/characters/palette-inference';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
    requireProject: vi.fn(),
}));

vi.mock('@/lib/characters/palette-inference', () => ({
    confirmPalette: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        seriesCharacter: { findFirst: vi.fn() },
        characterVariant: { findFirst: vi.fn() },
    },
}));

const requireSessionMock = vi.mocked(requireSession);
const requireProjectMock = vi.mocked(requireProject);
const confirmPaletteMock = vi.mocked(confirmPalette);
const prismaMock = vi.mocked(prisma, { deep: true });

describe('palette confirmation route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('rejects requests without a palette owner', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        requireProjectMock.mockResolvedValue({ project: { seriesId: 'series-1' } });

        const request = new NextRequest('http://localhost/api/projects/project-1/characters/palettes/confirm', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                hairColor: '#111111',
                eyeColor: '#222222',
                skinTone: '#333333',
            }),
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'project-1' }) });
        expect(response.status).toBe(400);
    });

    it('confirms a palette for a series character', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        requireProjectMock.mockResolvedValue({ project: { seriesId: 'series-1' } });
        prismaMock.seriesCharacter.findFirst.mockResolvedValue({ id: 'ckv9t9x0c0000l3p2n7s3x9y1' });
        confirmPaletteMock.mockResolvedValue({ id: 'palette-1' });

        const request = new NextRequest('http://localhost/api/projects/project-1/characters/palettes/confirm', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                seriesCharacterId: 'ckv9t9x0c0000l3p2n7s3x9y1',
                hairColor: '#111111',
                eyeColor: '#222222',
                skinTone: '#333333',
            }),
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'project-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.palette.id).toBe('palette-1');
        expect(confirmPaletteMock).toHaveBeenCalledTimes(1);
    });
});
