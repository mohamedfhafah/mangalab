import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ColorStyle, Resolution } from '@/types';

const generateContentMock = vi.hoisted(() => vi.fn());
const googleGenAIMock = vi.hoisted(() =>
    vi.fn(function GoogleGenAI() {
        return {
            models: {
                generateContent: generateContentMock,
            },
        };
    })
);

vi.mock('@google/genai', () => ({
    GoogleGenAI: googleGenAIMock,
}));

const originalEnv = {
    GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT,
    GOOGLE_APPLICATION_CREDENTIALS: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_FLASH_MODEL_NAME: process.env.GEMINI_FLASH_MODEL_NAME,
    GEMINI_PRO_MODEL_NAME: process.env.GEMINI_PRO_MODEL_NAME,
};

function restoreEnv() {
    if (originalEnv.GOOGLE_CLOUD_PROJECT === undefined) {
        delete process.env.GOOGLE_CLOUD_PROJECT;
    } else {
        process.env.GOOGLE_CLOUD_PROJECT = originalEnv.GOOGLE_CLOUD_PROJECT;
    }

    if (originalEnv.GOOGLE_APPLICATION_CREDENTIALS === undefined) {
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    } else {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = originalEnv.GOOGLE_APPLICATION_CREDENTIALS;
    }

    if (originalEnv.GEMINI_API_KEY === undefined) {
        delete process.env.GEMINI_API_KEY;
    } else {
        process.env.GEMINI_API_KEY = originalEnv.GEMINI_API_KEY;
    }

    if (originalEnv.GEMINI_FLASH_MODEL_NAME === undefined) {
        delete process.env.GEMINI_FLASH_MODEL_NAME;
    } else {
        process.env.GEMINI_FLASH_MODEL_NAME = originalEnv.GEMINI_FLASH_MODEL_NAME;
    }

    if (originalEnv.GEMINI_PRO_MODEL_NAME === undefined) {
        delete process.env.GEMINI_PRO_MODEL_NAME;
    } else {
        process.env.GEMINI_PRO_MODEL_NAME = originalEnv.GEMINI_PRO_MODEL_NAME;
    }
}

async function loadGemini() {
    vi.resetModules();
    return import('./gemini');
}

describe('gemini', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        restoreEnv();
        delete process.env.GEMINI_API_KEY;
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
        process.env.GOOGLE_CLOUD_PROJECT = 'project-id';
    });

    afterEach(() => {
        restoreEnv();
    });

    it('throws when project is not configured', async () => {
        delete process.env.GOOGLE_CLOUD_PROJECT;
        const { translatePage } = await loadGemini();

        await expect(translatePage('iVBORabc', 'en', 'HD' as Resolution)).rejects.toThrow('Gemini API not configured');
    });

    it('colorizes with flash model for HD resolution', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        generateContentMock.mockResolvedValue({
            candidates: [
                { content: { parts: [{ inlineData: { data: 'image-data' } }] } },
            ],
        });

        const { colorizePage } = await loadGemini();
        const result = await colorizePage('iVBORabc', 'ANIME' as ColorStyle, undefined, 'HD' as Resolution);

        expect(result).toBe('image-data');
        const call = generateContentMock.mock.calls[0]?.[0];
        expect(call.model).toBe('flash-model');
        const lastPart = call.contents[0].parts.at(-1);
        expect(lastPart.inlineData.mimeType).toBe('image/png');
    });

    it('retries on transient errors before succeeding', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        generateContentMock
            .mockRejectedValueOnce({ status: 500, message: 'internal error' })
            .mockResolvedValueOnce({
                candidates: [
                    { content: { parts: [{ inlineData: { data: 'image-data' } }] } },
                ],
            });

        vi.useFakeTimers();
        try {
            const { colorizePage } = await loadGemini();
            const promise = colorizePage('iVBORabc', 'ANIME' as ColorStyle, undefined, 'HD' as Resolution);
            await vi.runAllTimersAsync();
            const result = await promise;

            expect(result).toBe('image-data');
            expect(generateContentMock).toHaveBeenCalledTimes(2);
        } finally {
            vi.useRealTimers();
            randomSpy.mockRestore();
        }
    });

    it('honors explicit PRO model selection', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        process.env.GEMINI_PRO_MODEL_NAME = 'pro-model';
        generateContentMock.mockResolvedValue({
            candidates: [
                { content: { parts: [{ inlineData: { data: 'image-data' } }] } },
            ],
        });

        const { colorizePage } = await loadGemini();
        await colorizePage('iVBORabc', 'ANIME' as ColorStyle, undefined, 'HD' as Resolution, 'PRO');

        expect(generateContentMock.mock.calls[0]?.[0]?.model).toBe('pro-model');
    });

    it('falls back to flash when pro model fails', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        process.env.GEMINI_PRO_MODEL_NAME = 'pro-model';
        generateContentMock
            .mockRejectedValueOnce({ status: 400, message: 'bad request' })
            .mockResolvedValueOnce({
                candidates: [
                    { content: { parts: [{ inlineData: { data: 'fallback-data' } }] } },
                ],
            });

        const { colorizePage } = await loadGemini();
        const result = await colorizePage('iVBORabc', 'ANIME' as ColorStyle, undefined, 'HD_PLUS' as Resolution);

        expect(result).toBe('fallback-data');
        expect(generateContentMock).toHaveBeenCalledTimes(2);
        expect(generateContentMock.mock.calls[0]?.[0]?.model).toBe('pro-model');
        expect(generateContentMock.mock.calls[1]?.[0]?.model).toBe('flash-model');
    });

    it('translates pages with language mapping', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        generateContentMock.mockResolvedValue({
            candidates: [
                { content: { parts: [{ inlineData: { data: 'translated' } }] } },
            ],
        });

        const { translatePage } = await loadGemini();
        const result = await translatePage('R0lGODabc', 'es', 'HD' as Resolution);

        expect(result).toBe('translated');
        const call = generateContentMock.mock.calls[0]?.[0];
        const prompt = call.contents[0].parts[0].text as string;
        expect(prompt).toContain('Spanish');
        expect(call.contents[0].parts[1].inlineData.mimeType).toBe('image/gif');
    });

    it('detects jpeg image types', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        generateContentMock.mockResolvedValue({
            candidates: [
                { content: { parts: [{ inlineData: { data: 'translated' } }] } },
            ],
        });

        const { translatePage } = await loadGemini();
        await translatePage('/9j/abc', 'en', 'HD' as Resolution);

        const call = generateContentMock.mock.calls[0]?.[0];
        expect(call.contents[0].parts[1].inlineData.mimeType).toBe('image/jpeg');
    });

    it('colorizes and translates with reference images', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        generateContentMock.mockResolvedValue({
            candidates: [
                { content: { parts: [{ inlineData: { data: 'combined' } }] } },
            ],
        });

        const { colorizeAndTranslatePage } = await loadGemini();
        const result = await colorizeAndTranslatePage(
            'UklGRabc',
            'REALISTIC' as ColorStyle,
            'Custom prompt',
            'fr',
            'HD' as Resolution,
            undefined,
            false,
            [
                { characterName: 'A', base64: 'ref1', mimeType: 'image/png' },
                { characterName: 'B', base64: 'ref2', mimeType: 'image/png' },
            ]
        );

        expect(result).toBe('combined');
        const parts = generateContentMock.mock.calls[0]?.[0]?.contents[0]?.parts ?? [];
        expect(parts).toHaveLength(4);
        expect(parts[1].inlineData.data).toBe('ref1');
        expect(parts[2].inlineData.data).toBe('ref2');
        expect(parts[3].inlineData.mimeType).toBe('image/webp');
    });

    // ===== Fallback Tests (lines 356-358, 445-447) =====

    it('falls back to flash when pro translate fails', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        process.env.GEMINI_PRO_MODEL_NAME = 'gemini-3-pro-image-preview';
        generateContentMock
            .mockRejectedValueOnce({ status: 400, message: 'pro model failed' })
            .mockResolvedValueOnce({
                candidates: [
                    { content: { parts: [{ inlineData: { data: 'fallback-translate' } }] } },
                ],
            });

        const { translatePage } = await loadGemini();
        // PRO is selected for HD_PLUS resolution
        const result = await translatePage('iVBORabc', 'en', 'HD_PLUS' as Resolution, 'PRO');

        expect(result).toBe('fallback-translate');
        expect(generateContentMock).toHaveBeenCalledTimes(2);
    });

    it('falls back to flash when pro colorize+translate fails', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        process.env.GEMINI_PRO_MODEL_NAME = 'pro-model';
        generateContentMock
            .mockRejectedValueOnce({ status: 400, message: 'pro model failed' })
            .mockResolvedValueOnce({
                candidates: [
                    { content: { parts: [{ inlineData: { data: 'fallback-ct' } }] } },
                ],
            });

        const { colorizeAndTranslatePage } = await loadGemini();
        const result = await colorizeAndTranslatePage(
            'iVBORabc',
            'ANIME' as ColorStyle,
            undefined,
            'es',
            'HD_PLUS' as Resolution,
            undefined,
            false,
            []
        );

        expect(result).toBe('fallback-ct');
        expect(generateContentMock).toHaveBeenCalledTimes(2);
        expect(generateContentMock.mock.calls[0]?.[0]?.model).toBe('pro-model');
        expect(generateContentMock.mock.calls[1]?.[0]?.model).toBe('flash-model');
    });

    it('throws error after fallback already attempted', async () => {
        process.env.GEMINI_FLASH_MODEL_NAME = 'flash-model';
        process.env.GEMINI_PRO_MODEL_NAME = 'pro-model';
        // Both pro and flash fail
        generateContentMock
            .mockRejectedValueOnce({ status: 400, message: 'pro failed' })
            .mockRejectedValueOnce({ status: 400, message: 'flash also failed' });

        const { colorizePage } = await loadGemini();

        await expect(
            colorizePage('iVBORabc', 'ANIME' as ColorStyle, undefined, 'HD_PLUS' as Resolution)
        ).rejects.toEqual({ status: 400, message: 'flash also failed' });
    });
});
