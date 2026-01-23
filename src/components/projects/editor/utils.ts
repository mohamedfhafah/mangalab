import type { EditorPage, EditorViewMode } from './types';

export function getProcessedImageUrl(page: EditorPage): string {
    return page.combinedUrl || page.colorizedUrl || page.translatedUrl || page.originalUrl;
}

export function getEditorImageUrl(page: EditorPage, viewMode: EditorViewMode): string {
    if (viewMode === 'colorized') {
        return getProcessedImageUrl(page);
    }
    if (page.combinedUrl && (viewMode === 'translated' || viewMode === 'combined')) {
        return page.combinedUrl;
    }
    switch (viewMode) {
        case 'translated':
            return page.translatedUrl || page.originalUrl;
        case 'combined':
            return page.combinedUrl || page.originalUrl;
        default:
            return page.originalUrl;
    }
}

export function getNavigationState(pages: EditorPage[], selectedPageId: string | null) {
    const index = selectedPageId ? pages.findIndex(page => page.id === selectedPageId) : -1;
    return {
        index,
        hasPrev: index > 0,
        hasNext: index > -1 && index < pages.length - 1,
    };
}
