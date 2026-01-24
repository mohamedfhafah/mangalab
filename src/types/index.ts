import type { ColorStyle, Resolution, Plan, Gender, ProjectStatus, PageStatus } from '@prisma/client';

// Re-export Prisma types
export type { ColorStyle, Resolution, Plan, Gender, ProjectStatus, PageStatus };

// Language codes (keep in sync with SUPPORTED_LANGUAGES in src/config)
export type LanguageCode =
    | 'en'
    | 'zh'
    | 'es'
    | 'hi'
    | 'ar'
    | 'bn'
    | 'pt'
    | 'ru'
    | 'ja'
    | 'fr';

// API response types
export interface ApiResponse<T = unknown> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

// Project types
export interface ProjectWithPages {
    id: string;
    name: string;
    status: ProjectStatus;
    colorStyle: ColorStyle;
    targetLang: string;
    resolution: Resolution;
    totalPages: number;
    processedPages: number;
    createdAt: Date;
    updatedAt: Date;
    pages: PageData[];
}

export interface PageData {
    id: string;
    pageNumber: number;
    originalUrl: string;
    colorizedUrl?: string | null;
    translatedUrl?: string | null;
    combinedUrl?: string | null;
    isBlank: boolean;
    isManga: boolean;
    status: PageStatus;
    errorMessage?: string | null;
}

// Processing options
export interface ProcessingOptions {
    colorize: boolean;
    translate: boolean;
    colorStyle: ColorStyle;
    customPrompt?: string;
    targetLang: LanguageCode;
    resolution: Resolution;
}

// Analysis result from Gemini
export interface PageAnalysis {
    isBlank: boolean;
    isManga: boolean;
    hasText: boolean;
    textRegions: {
        x: number;
        y: number;
        width: number;
        height: number;
        text?: string;
    }[];
    confidence: number;
}
