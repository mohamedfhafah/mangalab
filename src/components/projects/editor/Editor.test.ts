/**
 * Editor UI logic tests
 * These focus on shared utilities rather than DOM rendering.
 */

import { describe, it, expect } from 'vitest';
import { getEditorImageUrl, getNavigationState, getProcessedImageUrl } from './utils';
import type { EditorPage } from './types';

describe('Editor utils', () => {
    const basePage: EditorPage = {
        id: 'page-1',
        pageNumber: 1,
        originalUrl: 'https://example.com/original.png',
        status: 'COMPLETED',
    };

    it('returns original image for original mode', () => {
        expect(getEditorImageUrl(basePage, 'original')).toBe(basePage.originalUrl);
    });

    it('prefers combined image for processed modes when available', () => {
        const page = { ...basePage, combinedUrl: 'https://example.com/combined.png' };
        expect(getEditorImageUrl(page, 'colorized')).toBe(page.combinedUrl);
        expect(getEditorImageUrl(page, 'translated')).toBe(page.combinedUrl);
        expect(getEditorImageUrl(page, 'combined')).toBe(page.combinedUrl);
    });

    it('falls back to colorized image when combined is missing', () => {
        const page = { ...basePage, colorizedUrl: 'https://example.com/color.png' };
        expect(getEditorImageUrl(page, 'colorized')).toBe(page.colorizedUrl);
        expect(getEditorImageUrl(page, 'combined')).toBe(page.originalUrl);
    });

    it('falls back to translated image when combined is missing', () => {
        const page = { ...basePage, translatedUrl: 'https://example.com/translated.png' };
        expect(getEditorImageUrl(page, 'translated')).toBe(page.translatedUrl);
    });

    it('falls back to original image when processed URLs are missing', () => {
        expect(getEditorImageUrl(basePage, 'colorized')).toBe(basePage.originalUrl);
        expect(getEditorImageUrl(basePage, 'translated')).toBe(basePage.originalUrl);
        expect(getEditorImageUrl(basePage, 'combined')).toBe(basePage.originalUrl);
    });
});

describe('getProcessedImageUrl', () => {
    const basePage: EditorPage = {
        id: 'page-1',
        pageNumber: 1,
        originalUrl: 'https://example.com/original.png',
        status: 'COMPLETED',
    };

    it('prefers combined url when available', () => {
        const page = { ...basePage, combinedUrl: 'https://example.com/combined.png' };
        expect(getProcessedImageUrl(page)).toBe(page.combinedUrl);
    });

    it('falls back to colorized url when combined is missing', () => {
        const page = { ...basePage, colorizedUrl: 'https://example.com/colorized.png' };
        expect(getProcessedImageUrl(page)).toBe(page.colorizedUrl);
    });

    it('falls back to translated url when only translation exists', () => {
        const page = { ...basePage, translatedUrl: 'https://example.com/translated.png' };
        expect(getProcessedImageUrl(page)).toBe(page.translatedUrl);
    });

    it('falls back to original when no processed urls exist', () => {
        expect(getProcessedImageUrl(basePage)).toBe(basePage.originalUrl);
    });
});

describe('Editor navigation state', () => {
    const pages: EditorPage[] = [
        { id: 'p1', pageNumber: 1, originalUrl: '1.png', status: 'COMPLETED' },
        { id: 'p2', pageNumber: 2, originalUrl: '2.png', status: 'COMPLETED' },
        { id: 'p3', pageNumber: 3, originalUrl: '3.png', status: 'COMPLETED' },
    ];

    it('returns no navigation when no selection', () => {
        const state = getNavigationState(pages, null);
        expect(state.index).toBe(-1);
        expect(state.hasPrev).toBe(false);
        expect(state.hasNext).toBe(false);
    });

    it('handles first page selection', () => {
        const state = getNavigationState(pages, 'p1');
        expect(state.index).toBe(0);
        expect(state.hasPrev).toBe(false);
        expect(state.hasNext).toBe(true);
    });

    it('handles middle page selection', () => {
        const state = getNavigationState(pages, 'p2');
        expect(state.index).toBe(1);
        expect(state.hasPrev).toBe(true);
        expect(state.hasNext).toBe(true);
    });

    it('handles last page selection', () => {
        const state = getNavigationState(pages, 'p3');
        expect(state.index).toBe(2);
        expect(state.hasPrev).toBe(true);
        expect(state.hasNext).toBe(false);
    });
});
