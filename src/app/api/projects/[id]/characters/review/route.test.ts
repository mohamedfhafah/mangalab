import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { GET, PATCH } from './route';
import { requireProject, requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
    requireProject: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        seriesCharacter: { findMany: vi.fn() },
        characterVariant: { findMany: vi.fn() },
        panel: { findMany: vi.fn() },
        characterAppearance: { findMany: vi.fn(), update: vi.fn() },
    },
}));

const requireSessionMock = vi.mocked(requireSession);
const requireProjectMock = vi.mocked(requireProject);
const prismaMock = vi.mocked(prisma, { deep: true });

describe('character review route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns panels and characters for review', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        requireProjectMock.mockResolvedValue({ project: { seriesId: 'series-1' } });
        prismaMock.seriesCharacter.findMany.mockResolvedValue([
            { id: 'char-1', name: 'Alpha', variants: [] },
        ]);
        prismaMock.panel.findMany.mockResolvedValue([
            {
                id: 'panel-1',
                panelIndex: 0,
                geometry: { x: 0, y: 0, width: 1, height: 1, unit: 'ratio' },
                cropUrl: null,
                page: { id: 'page-1', pageNumber: 1, originalUrl: 'https://example.com/page.png' },
                appearances: [
                    {
                        id: 'appearance-1',
                        appearanceIndex: 0,
                        bbox: { x: 0, y: 0, width: 1, height: 1, unit: 'ratio' },
                        cropUrl: null,
                        confidence: 0.5,
                        status: 'REVIEW',
                        seriesCharacterId: null,
                        variantId: null,
                        unknownClusterId: null,
                    },
                ],
            },
        ]);

        const request = new NextRequest('http://localhost/api/projects/project-1/characters/review');
        const response = await GET(request, { params: Promise.resolve({ id: 'project-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.characters).toHaveLength(1);
        expect(data.panels).toHaveLength(1);
    });

    it('updates assignments to matched when a character is set', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        requireProjectMock.mockResolvedValue({ project: { seriesId: 'series-1' } });
        prismaMock.characterAppearance.findMany.mockResolvedValue([{ id: 'appearance-1' }]);
        prismaMock.seriesCharacter.findMany.mockResolvedValue([{ id: 'char-1' }]);
        prismaMock.characterAppearance.update.mockResolvedValue({ id: 'appearance-1' });

        const request = new NextRequest('http://localhost/api/projects/project-1/characters/review', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                updates: [{ appearanceId: 'appearance-1', seriesCharacterId: 'char-1' }],
            }),
        });

        const response = await PATCH(request, { params: Promise.resolve({ id: 'project-1' }) });
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data.updated).toBe(1);
        expect(prismaMock.characterAppearance.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'appearance-1' },
            data: expect.objectContaining({
                status: 'MATCHED',
                seriesCharacterId: 'char-1',
                variantId: null,
                unknownClusterId: null,
            }),
        }));
    });

    it('rejects matched status without a character', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        requireProjectMock.mockResolvedValue({ project: { seriesId: 'series-1' } });
        prismaMock.characterAppearance.findMany.mockResolvedValue([{ id: 'appearance-1' }]);

        const request = new NextRequest('http://localhost/api/projects/project-1/characters/review', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                updates: [{ appearanceId: 'appearance-1', status: 'MATCHED' }],
            }),
        });

        const response = await PATCH(request, { params: Promise.resolve({ id: 'project-1' }) });
        const data = await response.json();

        expect(response.status).toBe(400);
        expect(data.error).toBe('Matched appearances require a character');
    });
});
