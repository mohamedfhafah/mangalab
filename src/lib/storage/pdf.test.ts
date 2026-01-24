import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getDocumentMock = vi.hoisted(() => vi.fn());

vi.mock('pdfjs-dist', () => ({
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: getDocumentMock,
}));

async function loadPdfModule() {
    vi.resetModules();
    return import('./pdf');
}

describe('pdf', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('throws on the server when PDF.js is unavailable', async () => {
        const { getPDFPageCount } = await loadPdfModule();

        await expect(getPDFPageCount({} as File)).rejects.toThrow('client side');
    });

    it('returns page count on the client', async () => {
        vi.stubGlobal('window', {});
        getDocumentMock.mockReturnValue({
            promise: Promise.resolve({ numPages: 4 }),
        });

        const { getPDFPageCount } = await loadPdfModule();
        const file = { arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)) } as unknown as File;

        await expect(getPDFPageCount(file)).resolves.toBe(4);
        expect(getDocumentMock).toHaveBeenCalled();
    });

    it('returns null for invalid page numbers', async () => {
        vi.stubGlobal('window', {});
        getDocumentMock.mockReturnValue({
            promise: Promise.resolve({ numPages: 1, getPage: vi.fn() }),
        });

        const { extractSinglePage } = await loadPdfModule();
        const file = { arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)) } as unknown as File;

        await expect(extractSinglePage(file, 2)).resolves.toBeNull();
    });

    it('collects errors when canvas context is missing', async () => {
        vi.stubGlobal('window', {});
        vi.stubGlobal('document', {
            createElement: () => ({
                getContext: () => null,
            }),
        });

        const page = {
            getViewport: () => ({ width: 100, height: 200 }),
            render: () => ({ promise: Promise.resolve() }),
            cleanup: vi.fn(),
        };
        const pdf = { numPages: 1, getPage: vi.fn().mockResolvedValue(page) };
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(pdf) });

        const { extractPagesFromPDF } = await loadPdfModule();
        const result = await extractPagesFromPDF(new ArrayBuffer(8));

        expect(result.pages).toHaveLength(0);
        expect(result.errors).toHaveLength(1);
        expect(result.totalPages).toBe(1);
    });

    it('extracts pages when rendering succeeds', async () => {
        vi.stubGlobal('window', {});
        const cleanupMock = vi.fn();
        const page = {
            getViewport: () => ({ width: 120, height: 200 }),
            render: () => ({ promise: Promise.resolve() }),
            cleanup: cleanupMock,
        };
        const pdf = { numPages: 1, getPage: vi.fn().mockResolvedValue(page) };
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(pdf) });

        vi.stubGlobal('document', {
            createElement: () => ({
                width: 0,
                height: 0,
                getContext: () => ({}),
                toBlob: (cb: (blob: Blob | null) => void) => {
                    cb(new Blob(['x'], { type: 'image/png' }));
                },
            }),
        });

        const { extractPagesFromPDF } = await loadPdfModule();
        const result = await extractPagesFromPDF(new ArrayBuffer(8), { maxPages: 1, scale: 1 });

        expect(result.pages).toHaveLength(1);
        expect(result.pages[0].width).toBe(120);
        expect(result.errors).toHaveLength(0);
        expect(cleanupMock).toHaveBeenCalled();
    });

    it('extracts a single page successfully', async () => {
        vi.stubGlobal('window', {});
        const cleanupMock = vi.fn();
        const page = {
            getViewport: () => ({ width: 200, height: 300 }),
            render: () => ({ promise: Promise.resolve() }),
            cleanup: cleanupMock,
        };
        const pdf = { numPages: 2, getPage: vi.fn().mockResolvedValue(page) };
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(pdf) });

        vi.stubGlobal('document', {
            createElement: () => ({
                width: 0,
                height: 0,
                getContext: () => ({}),
                toBlob: (cb: (blob: Blob | null) => void) => {
                    cb(new Blob(['x'], { type: 'image/png' }));
                },
            }),
        });

        const { extractSinglePage } = await loadPdfModule();
        const file = { arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)) } as unknown as File;
        const result = await extractSinglePage(file, 1, 1);

        expect(result).toEqual(expect.objectContaining({
            pageNumber: 1,
            width: 200,
            height: 300,
        }));
        expect(cleanupMock).toHaveBeenCalled();
    });
});
