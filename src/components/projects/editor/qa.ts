import type { EditorPage, QaFlag } from './types';

const LOW_DETECTION_CONFIDENCE = 0.4;
const LOW_TEXT_CONFIDENCE = 0.5;

export function getQaFlags(page?: EditorPage | null): QaFlag[] {
    if (!page?.analysisData) return [];

    const flags: QaFlag[] = [];
    const detectionConfidence = page.analysisData.detection?.confidence;
    const colorValidation = page.analysisData.qa?.colorValidation;
    const translation = page.analysisData.qa?.translation;
    const processingError = page.analysisData.processingError;

    if (typeof detectionConfidence === 'number' && detectionConfidence < LOW_DETECTION_CONFIDENCE) {
        flags.push({
            id: 'low-detection-confidence',
            level: 'warning',
            label: 'Low character detection confidence',
            detail: `Confidence ${detectionConfidence.toFixed(2)}`,
        });
    }

    if (colorValidation?.issues?.length) {
        flags.push({
            id: 'color-validation',
            level: 'error',
            label: 'Color validation issues',
            detail: colorValidation.issues.join('; '),
        });
    }

    if (translation?.hasText === false) {
        flags.push({
            id: 'translation-text-missing',
            level: 'warning',
            label: 'Translated text may be missing',
            detail: 'No readable text detected in output',
        });
    } else if (typeof translation?.confidence === 'number' && translation.confidence < LOW_TEXT_CONFIDENCE) {
        flags.push({
            id: 'translation-low-confidence',
            level: 'info',
            label: 'Low text confidence',
            detail: `Confidence ${translation.confidence.toFixed(2)}`,
        });
    }

    if (processingError) {
        flags.push({
            id: 'processing-error',
            level: 'error',
            label: `Processing error: ${processingError.code}`,
            detail: processingError.hint || processingError.message,
        });
    }

    return flags;
}
