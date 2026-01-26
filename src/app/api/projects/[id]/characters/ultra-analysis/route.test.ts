import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { POST } from './route';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { searchCharactersOnline } from '@/lib/characters/character-search';

vi.mock('@/lib/security/rate-limit', () => ({
    withRateLimit: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/lib/api/guards', () => ({
    requireSession: vi.fn(),
    requireProject: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        user: {
            findUnique: vi.fn(),
            updateMany: vi.fn(),
        },
    },
}));

vi.mock('@/lib/characters/character-search', () => ({
    searchCharactersOnline: vi.fn().mockResolvedValue({
        seriesName: 'Test',
        artStyle: undefined,
        characters: [],
        sources: [],
    }),
}));

const mockGenerateContent = vi.fn().mockResolvedValue({
    text: JSON.stringify({
        characters: [
            {
                name: 'Test Character',
                hairColor: '#000000',
                eyeColor: '#000000',
                skinTone: '#ffffff',
                outfits: [{ name: 'Default', primary: '#000000' }],
                confidence: 0.9,
            },
        ],
    }),
});

vi.mock('@/lib/ai/gemini', () => ({
    getTextGenAI: () => ({
        models: { generateContent: mockGenerateContent },
    }),
    getVisionGenAI: () => ({
        models: { generateContent: mockGenerateContent },
    }),
}));

const requireSessionMock = vi.mocked(requireSession);
const prismaMock = vi.mocked(prisma, { deep: true });
const searchCharactersOnlineMock = vi.mocked(searchCharactersOnline);

describe('ultra-analysis route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('deducts credits in temp mode', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.user.findUnique.mockResolvedValue({ credits: 200, isUnlimited: false });
        prismaMock.user.updateMany.mockResolvedValue({ count: 1 });

        const request = new NextRequest('http://localhost/api/projects/temp/characters/ultra-analysis', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ mangaName: 'Test' }),
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'temp' }) });
        expect(response.status).toBe(200);
        expect(prismaMock.user.updateMany).toHaveBeenCalledTimes(1);
        expect(searchCharactersOnlineMock).toHaveBeenCalledWith('Test', 10, {
            mediaType: 'auto',
            useImageColors: true,
        });
    });
});
