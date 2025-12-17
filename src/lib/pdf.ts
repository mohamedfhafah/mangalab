/**
 * PDF.js utilities for extracting images from PDF files
 * Client-side only - uses dynamic import to avoid SSR issues
 */

export interface PDFPage {
    pageNumber: number;
    imageBlob: Blob;
    width: number;
    height: number;
}

export interface PDFExtractionResult {
    totalPages: number;
    pages: PDFPage[];
    errors: string[];
}

// Lazy-load pdfjs-dist only on client
let pdfjsLib: typeof import('pdfjs-dist') | null = null;

async function getPdfJs() {
    if (pdfjsLib) return pdfjsLib;

    // Only import on client side
    if (typeof window === 'undefined') {
        throw new Error('PDF.js can only be used on the client side');
    }

    const pdfjs = await import('pdfjs-dist');

    // Set up the worker
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
    ).toString();

    pdfjsLib = pdfjs;
    return pdfjs;
}

/**
 * Extract all pages from a PDF as images
 */
export async function extractPagesFromPDF(
    pdfFile: File | ArrayBuffer,
    options: {
        scale?: number;
        format?: 'png' | 'jpeg';
        quality?: number;
        maxPages?: number;
    } = {}
): Promise<PDFExtractionResult> {
    const {
        scale = 2,
        format = 'png',
        quality = 0.92,
        maxPages = 100,
    } = options;

    const pdfjs = await getPdfJs();
    const errors: string[] = [];
    const pages: PDFPage[] = [];

    try {
        // Load PDF document
        let data: ArrayBuffer;
        if (pdfFile instanceof File) {
            data = await pdfFile.arrayBuffer();
        } else {
            data = pdfFile;
        }

        const pdf = await pdfjs.getDocument({ data }).promise;
        const totalPages = Math.min(pdf.numPages, maxPages);

        // Process each page
        for (let i = 1; i <= totalPages; i++) {
            try {
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale });

                // Create canvas for rendering
                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');

                if (!context) {
                    errors.push(`Failed to get canvas context for page ${i}`);
                    continue;
                }

                canvas.width = viewport.width;
                canvas.height = viewport.height;

                // Render page to canvas
                await page.render({
                    canvas,
                    canvasContext: context,
                    viewport,
                }).promise;

                // Convert to blob
                const blob = await new Promise<Blob>((resolve, reject) => {
                    canvas.toBlob(
                        (b) => {
                            if (b) resolve(b);
                            else reject(new Error('Failed to create blob'));
                        },
                        `image/${format}`,
                        quality
                    );
                });

                pages.push({
                    pageNumber: i,
                    imageBlob: blob,
                    width: viewport.width,
                    height: viewport.height,
                });

                // Cleanup
                page.cleanup();
            } catch (pageError) {
                errors.push(`Error processing page ${i}: ${pageError}`);
            }
        }

        return {
            totalPages: pdf.numPages,
            pages,
            errors,
        };
    } catch (error) {
        throw new Error(`Failed to load PDF: ${error}`);
    }
}

/**
 * Get PDF page count without extracting
 */
export async function getPDFPageCount(pdfFile: File): Promise<number> {
    const pdfjs = await getPdfJs();
    const data = await pdfFile.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data }).promise;
    return pdf.numPages;
}

/**
 * Extract a single page from PDF
 */
export async function extractSinglePage(
    pdfFile: File,
    pageNumber: number,
    scale: number = 2
): Promise<PDFPage | null> {
    const pdfjs = await getPdfJs();

    try {
        const data = await pdfFile.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data }).promise;

        if (pageNumber < 1 || pageNumber > pdf.numPages) {
            return null;
        }

        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (!context) return null;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        await page.render({
            canvas,
            canvasContext: context,
            viewport,
        }).promise;

        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                (b) => {
                    if (b) resolve(b);
                    else reject(new Error('Failed to create blob'));
                },
                'image/png',
                0.92
            );
        });

        page.cleanup();

        return {
            pageNumber,
            imageBlob: blob,
            width: viewport.width,
            height: viewport.height,
        };
    } catch {
        return null;
    }
}
