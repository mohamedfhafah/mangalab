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

const mockGenerateContent = vi.fn();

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
        mockGenerateContent.mockReset().mockResolvedValue({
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

    it('normalizes unknown colors before merge prompt', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.user.findUnique.mockResolvedValue({ credits: 200, isUnlimited: false });
        prismaMock.user.updateMany.mockResolvedValue({ count: 1 });

        mockGenerateContent
            .mockResolvedValueOnce({
                text: JSON.stringify({
                    characters: [
                        {
                            name: 'Alpha',
                            hairColor: 'unknown',
                            eyeColor: 'n/a',
                            skinTone: 'not specified',
                            outfits: [{ name: 'Default', primary: 'unknown' }],
                        },
                    ],
                }),
            })
            .mockResolvedValueOnce({
                text: JSON.stringify({
                    characters: [
                        {
                            name: 'Alpha',
                            hairColor: '#000000',
                            eyeColor: '#000000',
                            skinTone: '#ffffff',
                            outfits: [{ name: 'Default', primary: '#000000' }],
                            confidence: 0.9,
                        },
                    ],
                }),
            });

        const request = new NextRequest('http://localhost/api/projects/temp/characters/ultra-analysis', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ textDescription: 'Alpha with unknown colors' }),
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'temp' }) });
        expect(response.status).toBe(200);

        const mergeCall = mockGenerateContent.mock.calls[1]?.[0];
        const mergePrompt = String(mergeCall?.contents ?? '');
        const jsonMatch = mergePrompt.match(/combining duplicates:\n([\s\S]*?)\n\nReturn JSON/);
        const jsonBlock = jsonMatch?.[1] ?? '';

        expect(jsonBlock).toContain('"hairColor":null');
        expect(jsonBlock).toContain('"eyeColor":null');
        expect(jsonBlock).toContain('"skinTone":null');
        expect(jsonBlock).toContain('"outfits":null');
        expect(jsonBlock).not.toMatch(/unknown/i);
    });

    it('returns empty output without merging when no candidates exist', async () => {
        requireSessionMock.mockResolvedValue({ session: { user: { id: 'user-1' } }, userId: 'user-1' });
        prismaMock.user.findUnique.mockResolvedValue({ credits: 200, isUnlimited: false });
        prismaMock.user.updateMany.mockResolvedValue({ count: 1 });

        const request = new NextRequest('http://localhost/api/projects/temp/characters/ultra-analysis', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({}),
        });

        const response = await POST(request, { params: Promise.resolve({ id: 'temp' }) });
        expect(response.status).toBe(200);

        const data = await response.json();
        expect(data.profiles).toEqual([]);
        expect(data.confidence).toBe(0);
        expect(mockGenerateContent).not.toHaveBeenCalled();
    });
});
