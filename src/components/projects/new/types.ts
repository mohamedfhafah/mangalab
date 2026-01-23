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
