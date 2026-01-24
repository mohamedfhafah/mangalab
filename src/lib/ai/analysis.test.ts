import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageAnalysisResult } from './analysis';

const generateContentMock = vi.hoisted(() => vi.fn());
const getGenerativeModelMock = vi.hoisted(() => vi.fn(() => ({
    generateContent: generateContentMock,
})));
const googleAiConstructorMock = vi.hoisted(() =>
    vi.fn(function GoogleGenerativeAI() {
        return {
            getGenerativeModel: getGenerativeModelMock,
        };
    })
);

vi.mock('@google/generative-ai', () => ({
    GoogleGenerativeAI: googleAiConstructorMock,
}));

const originalEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
};

function restoreEnv() {
    if (originalEnv.GEMINI_API_KEY === undefined) {
        delete process.env.GEMINI_API_KEY;
    } else {
        process.env.GEMINI_API_KEY = originalEnv.GEMINI_API_KEY;
    }
}

async function loadAnalysis() {
    vi.resetModules();
    return import('./analysis');
}

describe('analysis', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        restoreEnv();
    });

    afterEach(() => {
        restoreEnv();
        vi.unstubAllGlobals();
    });

    it('throws when Gemini API is not configured', async () => {
        delete process.env.GEMINI_API_KEY;
        const { analyzePage } = await loadAnalysis();

        await expect(analyzePage('base64')).rejects.toThrow('Gemini API not configured');
        expect(generateContentMock).not.toHaveBeenCalled();
    });

    it('parses JSON responses from Gemini', async () => {
        process.env.GEMINI_API_KEY = 'test-key';
        generateContentMock.mockResolvedValue({
            response: {
                text: () => 'prefix {"isBlankPage":true,"isMangaPage":false,"hasText":true,"textLanguage":"en","confidence":0.9,"description":"ok"} suffix',
            },
        });

        const { analyzePage } = await loadAnalysis();
        const result = await analyzePage('base64');

        expect(result).toEqual({
            isBlankPage: true,
            isMangaPage: false,
            hasText: true,
            textLanguage: 'en',
            confidence: 0.9,
            description: 'ok',
        });
    });

    it('returns defaults when Gemini response lacks JSON', async () => {
        process.env.GEMINI_API_KEY = 'test-key';
        generateContentMock.mockResolvedValue({
            response: {
                text: () => 'no json here',
            },
        });

        const { analyzePage } = await loadAnalysis();
        const result = await analyzePage('base64');

        expect(result.description).toBe('Analysis failed');
        expect(result.hasText).toBe(false);
    });

    it('reports progress when analyzing multiple pages', async () => {
        process.env.GEMINI_API_KEY = 'test-key';
        generateContentMock.mockResolvedValue({
            response: {
                text: () => '{"isBlankPage":false,"isMangaPage":true,"hasText":false,"textLanguage":null,"confidence":0.7,"description":"ok"}',
            },
        });
        const { analyzePages } = await loadAnalysis();
        const progress = vi.fn();

        vi.useFakeTimers();
        const promise = analyzePages(['a', 'b'], progress);
        await vi.runAllTimersAsync();
        const results = await promise;
        vi.useRealTimers();

        expect(results).toHaveLength(2);
        expect(progress).toHaveBeenCalledWith(1, 2);
        expect(progress).toHaveBeenCalledWith(2, 2);
    });

    it('filters out blank or invalid pages', async () => {
        const { filterValidPages } = await loadAnalysis();
        const baseAnalysis: PageAnalysisResult = {
            isBlankPage: false,
            isMangaPage: true,
            hasText: false,
            textLanguage: null,
            confidence: 0.8,
            description: 'mock',
        };
        const pages: Array<{ id: number; analysis?: PageAnalysisResult }> = [
            { id: 1, analysis: { ...baseAnalysis, isBlankPage: true } },
            { id: 2, analysis: { ...baseAnalysis } },
            { id: 3 },
            { id: 4, analysis: { ...baseAnalysis, isMangaPage: false } },
        ];

        const result = filterValidPages(pages);

        expect(result.map(page => page.id)).toEqual([2, 3]);
    });

    it('converts blobs and files to base64', async () => {
        class MockFileReader {
            result: string | null = null;
            onloadend: null | (() => void) = null;
            onerror: null | ((err: unknown) => void) = null;

            readAsDataURL() {
                const encoded = Buffer.from('hello', 'utf8').toString('base64');
                this.result = `data:text/plain;base64,${encoded}`;
                if (this.onloadend) this.onloadend();
            }
        }

        vi.stubGlobal('FileReader', MockFileReader);

        const { blobToBase64, fileToBase64 } = await loadAnalysis();

        await expect(blobToBase64({} as Blob)).resolves.toBe('aGVsbG8=');
        await expect(fileToBase64({} as File)).resolves.toBe('aGVsbG8=');
    });
});
