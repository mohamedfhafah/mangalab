export type ProjectSettings = {
    colorize: boolean;
    translate: boolean;
    colorStyle: string;
    customStylePrompt: string;
    targetLang: string;
    customLang: string;
    useCustomLang: boolean;
    resolution: string;
    aiModel: 'FLASH' | 'PRO';
    seriesId: string | null;
    seriesName: string;
    importCharacters: boolean;
};

export type SeriesOption = {
    id: string;
    name: string;
    projectCount?: number;
};

export interface ExtractedPage {
    id: string;
    pageNumber: number;
    blob: Blob;
    preview: string;
    isBlank?: boolean;
    isManga?: boolean;
    isSelected: boolean;
}
