import { ColorStyle, Resolution, Plan, Gender, ProjectStatus, PageStatus } from '@prisma/client';

// Re-export Prisma types
export { ColorStyle, Resolution, Plan, Gender, ProjectStatus, PageStatus };

// Supported Languages
export const SUPPORTED_LANGUAGES = [
    { code: 'en', name: 'English', flag: '🇬🇧' },
    { code: 'zh', name: 'Mandarin Chinese', flag: '🇨🇳' },
    { code: 'es', name: 'Spanish', flag: '🇪🇸' },
    { code: 'hi', name: 'Hindi', flag: '🇮🇳' },
    { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
    { code: 'bn', name: 'Bengali', flag: '🇧🇩' },
    { code: 'pt', name: 'Portuguese', flag: '🇵🇹' },
    { code: 'ru', name: 'Russian', flag: '🇷🇺' },
    { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
    { code: 'fr', name: 'French', flag: '🇫🇷' },
] as const;

export type LanguageCode = typeof SUPPORTED_LANGUAGES[number]['code'];

// Color Styles with descriptions
export const COLOR_STYLES = [
    {
        value: 'ANIME' as ColorStyle,
        label: 'Anime',
        description: 'Vibrant, saturated colors with cel-shading',
        icon: '🎨',
    },
    {
        value: 'REALISTIC' as ColorStyle,
        label: 'Realistic',
        description: 'Cinematic colors with naturalistic lighting',
        icon: '🎬',
    },
    {
        value: 'SOFT' as ColorStyle,
        label: 'Soft Pastel',
        description: 'Gentle, dreamy aesthetic with pastel tones',
        icon: '🌸',
    },
    {
        value: 'CUSTOM' as ColorStyle,
        label: 'Custom',
        description: 'Define your own color style',
        icon: '✨',
    },
] as const;

// Resolution options with credits and premium info
export const RESOLUTIONS: readonly {
    value: Resolution;
    label: string;
    available: string[];
    credits: number;
    premium: boolean;
    model: 'flash' | 'pro';
    description: string;
}[] = [
        {
            value: 'HD',
            label: 'HD (1080p)',
            available: ['FREE', 'PRO', 'PRO_PLUS'],
            credits: 1,
            premium: false,
            model: 'flash',
            description: 'Fast processing, good quality',
        },
        {
            value: 'HD' as Resolution, // HD_PRO mapped to HD but uses Pro model
            label: 'HD Pro (1080p)',
            available: ['PRO', 'PRO_PLUS'],
            credits: 2,
            premium: true,
            model: 'pro',
            description: 'Best quality at 1080p',
        },
        {
            value: 'HD_PLUS',
            label: 'HD+ (1440p)',
            available: ['PRO_PLUS'],
            credits: 3,
            premium: true,
            model: 'pro',
            description: 'High resolution output',
        },
        {
            value: 'FOUR_K',
            label: '4K (2160p)',
            available: ['PRO_PLUS'],
            credits: 5,
            premium: true,
            model: 'pro',
            description: 'Maximum detail',
        },
    ];

// Plan features
export const PLAN_FEATURES = {
    FREE: {
        name: 'Free',
        price: 0,
        credits: 3,
        maxProjects: 1,
        historyDays: 7,
        maxUploadSize: 50 * 1024 * 1024,
        resolutions: ['HD'] as Resolution[],
        batchProcessing: false,
        priorityQueue: false,
    },
    PRO: {
        name: 'Pro',
        price: 9.99,
        credits: -1, // Unlimited
        maxProjects: 10,
        historyDays: 30,
        maxUploadSize: 100 * 1024 * 1024,
        resolutions: ['HD'] as Resolution[],
        batchProcessing: true,
        priorityQueue: false,
    },
    PRO_PLUS: {
        name: 'Pro+',
        price: 19.99,
        credits: -1, // Unlimited
        maxProjects: -1, // Unlimited
        historyDays: -1, // Forever
        maxUploadSize: 200 * 1024 * 1024,
        resolutions: ['HD', 'HD_PLUS', 'FOUR_K'] as Resolution[],
        batchProcessing: true,
        priorityQueue: true,
    },
} as const;

// File upload limits
export const UPLOAD_LIMITS = {
    maxPdfSize: 50 * 1024 * 1024, // 50MB
    maxImageSize: 10 * 1024 * 1024, // 10MB
    maxImagesPerUpload: 100,
    allowedImageTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedPdfTypes: ['application/pdf'],
};

// Alias for compatibility
export const FILE_LIMITS = {
    maxFileSize: 50 * 1024 * 1024, // 50MB default
};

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
