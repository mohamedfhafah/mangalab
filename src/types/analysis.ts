export type PageAnalysisResult = {
    isBlankPage: boolean;
    isMangaPage: boolean;
    hasText: boolean;
    textLanguage: string | null;
    confidence: number;
    description: string;
};
