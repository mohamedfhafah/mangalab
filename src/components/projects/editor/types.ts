export interface EditorPage {
    id: string;
    pageNumber: number;
    originalUrl: string;
    colorizedUrl?: string;
    translatedUrl?: string;
    combinedUrl?: string;
    status: string;
    analysisData?: EditorPageAnalysisData | null;
}

export type QaFlagLevel = 'info' | 'warning' | 'error';

export interface QaFlag {
    id: string;
    level: QaFlagLevel;
    label: string;
    detail?: string;
}

export interface EditorQaValidation {
    valid: boolean;
    issues: string[];
    confidence: number;
    skipped?: boolean;
    reason?: string;
}

export interface EditorQaTranslation {
    hasText?: boolean;
    textLanguage?: string | null;
    confidence?: number;
    skipped?: boolean;
    reason?: string;
}

export interface EditorRevisionSettings {
    style?: string;
    targetLang?: string;
    resolution?: string;
    prompt?: string;
    aiModel?: string;
    actions?: {
        colorize?: boolean;
        translate?: boolean;
    };
}

export interface EditorPageRevision {
    id: string;
    createdAt: string;
    source?: string;
    settings?: EditorRevisionSettings;
    colorizedUrl?: string | null;
    translatedUrl?: string | null;
    combinedUrl?: string | null;
}

export type EditorTextAlign = 'left' | 'center' | 'right';

export interface EditorTextLayer {
    id: string;
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    lineHeight: number;
    fontFamily: string;
    color: string;
    backgroundColor: string;
    align: EditorTextAlign;
}

export interface EditorPageAnalysisData {
    detection?: {
        confidence?: number;
        characters?: string[];
        sceneContext?: {
            lighting?: string;
            mood?: string;
            environment?: string;
        };
    };
    detectionMeta?: {
        profilesSignature?: string;
    };
    qa?: {
        colorValidation?: EditorQaValidation;
        translation?: EditorQaTranslation;
        lastCheckedAt?: string;
    };
    revisions?: EditorPageRevision[];
    currentRevisionId?: string;
    textLayers?: EditorTextLayer[];
    processingError?: {
        code: string;
        message: string;
        hint?: string;
        retryable?: boolean;
        at?: string;
    };
}

export interface EditorProcessingJob {
    id: string;
    status: string;
    totalPages: number;
    processedPages: number;
    failedPages: number;
    metadata?: {
        mode?: string;
    } | null;
    lastError?: string | null;
    lastErrorCode?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
    createdAt?: string;
    updatedAt?: string;
}

export interface EditorProject {
    id: string;
    name: string;
    status: string;
    colorStyle: string;
    targetLang: string;
    resolution: string;
    aiModel?: string;
    totalPages: number;
    processedPages: number;
    pages: EditorPage[];
    doColorize?: boolean;
    doTranslate?: boolean;
    processingJobs?: EditorProcessingJob[];
}

export type EditorViewMode = 'original' | 'colorized' | 'translated' | 'combined' | 'compare' | 'overlay' | 'diff';
