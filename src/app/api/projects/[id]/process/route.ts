import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { colorizePage, translatePage, colorizeAndTranslatePage } from '@/lib/ai/gemini';
import { analyzePage } from '@/lib/ai/analysis';
import { getFileAsBase64, uploadFile } from '@/lib/storage';
import type { ColorStyle, Resolution } from '@/types';
import { notifyProcessingStatus, checkAndNotifyCredits, pushToSSE } from '@/lib/comms/notifications';
import { Prisma, type CharacterProfile } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { detectImageMimeFromBase64, extensionForImageMime } from '@/lib/utils/image-mime';
import { getCreditsPerPage } from '@/lib/billing/pricing';
import { isResolutionAllowedForPlan } from '@/lib/processing/resolution';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { classifyProcessingError, type ProcessingErrorDetails } from '@/lib/processing/processing-errors';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';
import { requireProject, requireSession } from '@/lib/api/guards';
import {
    detectActiveCharactersFromBase64,
    filterActiveProfiles,
    buildLightingInstructions,
    buildCharacterReferenceData,
    validateColorization,
    buildProfilesSignature,
    shouldUseDetection,
    buildReferenceFallbackMap,
    applyReferenceFallbacks,
    type ReferenceImageData,
    type ReferenceImageCache,
    type ReferenceFallbackMap,
    type SceneContext,
    type DetectionResult,
} from '@/lib/ai/character-detection';
import {
    isCharacterGroundingEnabled,
    parseGroundingSnapshot,
    resolveGroundedProfiles,
    selectCharacterStrategy,
    type GroundingSnapshot,
} from '@/lib/characters/grounding';
import {
    buildGroundingCacheKey,
    queueGroundingPipelineForPage,
    runGroundingPipelineForPage,
    type GroundingPipelineState,
} from '@/lib/characters/grounding-pipeline';
import { buildPaletteLockedPromptForPage } from '@/lib/characters/prompt-builder';
import { buildGroundingSnapshotForPage } from '@/lib/characters/grounding-snapshot';

const logger = createLogger('project-process');
const MAX_REVISIONS = 20;
const MAX_RETRIES = 3;
const RETRY_DELAY_BASE = 5000; // 5 seconds base delay
const PROCESSING_ASYNC_MODE = process.env.PROCESSING_ASYNC_MODE || 'after';
const USE_AFTER = PROCESSING_ASYNC_MODE !== 'inline';
const GROUNDING_ASYNC_MODE = process.env.GROUNDING_ASYNC_MODE || 'after';
const USE_GROUNDING_AFTER = GROUNDING_ASYNC_MODE !== 'inline';

// Force dynamic to prevent caching processing results
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes timeout for pro/hobby plans

type AnalysisData = {
    detection?: DetectionResult;
    detectionMeta?: { profilesSignature?: string };
    grounding?: GroundingSnapshot;
    groundingPipeline?: GroundingPipelineState;
    qa?: {
        colorValidation?: {
            valid: boolean;
            issues: string[];
            confidence: number;
            skipped?: boolean;
            reason?: string;
        };
        translation?: {
            hasText?: boolean;
            textLanguage?: string | null;
            confidence?: number;
            skipped?: boolean;
            reason?: string;
        };
        lastCheckedAt?: string;
    };
    revisions?: Array<{
        id: string;
        createdAt: string;
        source?: string;
        settings?: Record<string, unknown>;
        colorizedUrl?: string | null;
        translatedUrl?: string | null;
        combinedUrl?: string | null;
    }>;
    currentRevisionId?: string;
    processingError?: {
        code: string;
        message: string;
        hint?: string;
        retryable?: boolean;
        at?: string;
    } | null;
};

type JobMode = 'pending' | 'failed' | 'all';

type ProcessingJobMetadata = {
    mode?: JobMode;
};

const ProcessBodySchema = z.object({
    action: z.enum(['start', 'pause', 'resume', 'retry_failed']).optional(),
    mode: z.enum(['pending', 'failed', 'all']).optional(),
});

const getProcessingMode = (rawMode?: string, action?: string): JobMode => {
    if (action === 'retry_failed') return 'failed';
    if (rawMode === 'failed' || rawMode === 'all') return rawMode;
    return 'pending';
};

const getPageFilterForMode = (mode: JobMode): Prisma.PageWhereInput => {
    if (mode === 'failed') return { status: 'FAILED' };
    if (mode === 'all') return { status: { in: ['PENDING', 'FAILED'] } };
    return { status: 'PENDING' };
};

const toInputJsonValue = (value: unknown): Prisma.InputJsonValue => (
    value as Prisma.InputJsonValue
);

const addJitter = (delay: number): number => {
    const jitter = delay * 0.3 * (Math.random() * 2 - 1);
    return Math.max(1000, delay + jitter);
};

const getSafeAnalysisData = (data: unknown): AnalysisData => {
    if (data && typeof data === 'object' && !Array.isArray(data)) {
        return data as AnalysisData;
    }
    return {};
};

const mergeAnalysisData = (current: AnalysisData, next: AnalysisData): AnalysisData => {
    const merged: AnalysisData = { ...current, ...next };
    if (current.groundingPipeline && !next.groundingPipeline) {
        merged.groundingPipeline = current.groundingPipeline;
    }
    if (current.grounding && !next.grounding) {
        merged.grounding = current.grounding;
    }
    return merged;
};

const mergeAnalysisDataForPage = async (pageId: string, next: AnalysisData): Promise<AnalysisData> => {
    const latest = await prisma.page.findUnique({
        where: { id: pageId },
        select: { analysisData: true },
    });
    const current = getSafeAnalysisData(latest?.analysisData);
    return mergeAnalysisData(current, next);
};

const scheduleGroundingPipeline = async (
    page: { id: string; originalUrl: string },
    base64Image: string,
    options: { forceInline?: boolean } = {}
): Promise<'after' | 'inline' | 'skipped'> => {
    const cacheKey = buildGroundingCacheKey(base64Image);
    const queued = await queueGroundingPipelineForPage(page.id, {
        cacheKey,
        sourceUrl: page.originalUrl,
    });

    if (queued === 'skipped') return 'skipped';

    if (USE_GROUNDING_AFTER && !options.forceInline) {
        after(() => runGroundingPipelineForPage({ pageId: page.id }));
        return 'after';
    }

    await runGroundingPipelineForPage({
        pageId: page.id,
        base64Image,
        sourceUrl: page.originalUrl,
        cacheKey,
    });

    return 'inline';
};

const runProcessingJob = async (jobId: string, userId: string) => {
    let projectId: string | null = null;
    try {
        const job = await prisma.processingJob.findUnique({
            where: { id: jobId },
            include: {
                project: {
                    include: {
                        user: true,
                    },
                },
            },
        });

        if (!job) {
            logger.warn('⚠️ [JOB] Job not found:', jobId);
            return;
        }

        if (!job.project || job.project.userId !== userId) {
            logger.warn('⚠️ [JOB] Unauthorized job access:', jobId);
            return;
        }

        if (job.status === 'PAUSED' || job.status === 'COMPLETED') {
            logger.debug('⏸️ [JOB] Job not runnable:', job.status);
            return;
        }

        projectId = job.projectId;
        const metadata = (job.metadata && typeof job.metadata === 'object')
            ? (job.metadata as ProcessingJobMetadata)
            : {};
        const mode = getProcessingMode(metadata.mode);

        const pagesToProcess = await prisma.page.findMany({
            where: {
                projectId: job.projectId,
                ...getPageFilterForMode(mode),
            },
            orderBy: { pageNumber: 'asc' },
        });

        if (pagesToProcess.length === 0) {
            await prisma.processingJob.update({
                where: { id: jobId },
                data: {
                    status: 'COMPLETED',
                    completedAt: new Date(),
                },
            });
            await syncProjectProcessingState(projectId);
            return;
        }

        await prisma.processingJob.update({
            where: { id: jobId },
            data: {
                status: 'RUNNING',
                startedAt: job.startedAt ?? new Date(),
            },
        });

        const project = job.project;
        const isPro = project.resolution === 'HD_PLUS' || project.resolution === 'FOUR_K';
        const concurrency = isPro ? 10 : 15;
        logger.debug(`🚀 Processing ${pagesToProcess.length} pages with concurrency ${concurrency} (${isPro ? 'Pro+' : 'Standard'})`);

        let allProfiles: CharacterProfile[] = [];
        if (project.doColorize) {
            try {
                allProfiles = await prisma.characterProfile.findMany({
                    where: { projectId: job.projectId },
                });
                logger.debug(`🎭 [BATCH] Loaded ${allProfiles.length} character profiles for project`);
                if (allProfiles.length > 0) {
                    logger.debug(`🎭 [BATCH] Profile names: ${allProfiles.map(p => p.name).join(', ')}`);
                }
            } catch (err) {
                logger.error('❌ [BATCH] Failed to load character profiles:', err);
            }
        }

        const effectiveAiModel = project.aiModel === 'PRO' || project.resolution !== 'HD' ? 'PRO' : 'FLASH';
        const profilesSignature = buildProfilesSignature(allProfiles);
        const referenceCache: ReferenceImageCache = new Map();
        let referenceFallbackMap: ReferenceFallbackMap = new Map();
        try {
            const referenceSources = await prisma.projectReference.findMany({
                where: { projectId: job.projectId },
                select: {
                    imageUrl: true,
                    extractedData: true,
                    extractedCharacters: { select: { name: true } },
                    createdAt: true,
                    isPrimary: true,
                    confidence: true,
                },
            });
            referenceFallbackMap = buildReferenceFallbackMap(referenceSources);
        } catch (err) {
            logger.warn('⚠️ [BATCH] Failed to load reference images:', err);
        }

        let runSuccessCount = 0;
        let runFailCount = 0;
        let jobProcessedCount = job.processedPages;

        const processPageWithRetry = async (
            page: typeof pagesToProcess[0],
            retryCount = 0
        ): Promise<{ success: boolean; pageId: string; error?: string; retries: number; errorDetails?: ProcessingErrorDetails }> => {
            const baseAnalysisData = getSafeAnalysisData(page.analysisData);
            const sanitizedAnalysisData = {
                ...baseAnalysisData,
                processingError: null,
            };

            try {
                await prisma.page.update({
                    where: { id: page.id },
                    data: {
                        status: 'PROCESSING',
                        errorMessage: retryCount > 0 ? `Retry attempt ${retryCount}/${MAX_RETRIES}` : null,
                        analysisData: toInputJsonValue(sanitizedAnalysisData),
                    },
                });

                const base64Image = await getFileAsBase64(page.originalUrl);
                const groundingEnabled = isCharacterGroundingEnabled();
                let groundingSnapshot = groundingEnabled
                    ? parseGroundingSnapshot(baseAnalysisData?.grounding)
                    : null;

                if (groundingEnabled) {
                    const hasSnapshot = Boolean(groundingSnapshot && groundingSnapshot.characterIds.length > 0);
                    let forceInline = false;
                    if (!hasSnapshot && project.doColorize) {
                        const matchedCount = await prisma.characterAppearance.count({
                            where: {
                                panel: { pageId: page.id },
                                status: 'MATCHED',
                                seriesCharacterId: { not: null },
                            },
                        });
                        forceInline = matchedCount === 0;
                    }

                    try {
                        const mode = await scheduleGroundingPipeline(page, base64Image, { forceInline });
                        if (mode === 'after') {
                            logger.debug('[GROUNDING] Pipeline queued for page', page.id);
                        }
                        if (forceInline) {
                            logger.debug('[GROUNDING] Pipeline ran inline for page', page.id);
                        }
                    } catch (err) {
                        logger.warn('[GROUNDING] Pipeline scheduling failed', err);
                    }

                    if (!hasSnapshot) {
                        const snapshot = await buildGroundingSnapshotForPage(page.id, baseAnalysisData);
                        if (snapshot) {
                            groundingSnapshot = snapshot;
                            if (!forceInline) {
                                const merged = await mergeAnalysisDataForPage(page.id, {
                                    ...sanitizedAnalysisData,
                                    grounding: snapshot,
                                });
                                await prisma.page.update({
                                    where: { id: page.id },
                                    data: { analysisData: toInputJsonValue(merged) },
                                });
                            }
                        }
                    }
                }

                let resultBase64 = '';
                let validationFailed = false;
                let validationIssues: string[] = [];
                let validationConfidence: number | null = null;
                let validationSkipped = true;
                let validationReason: string | null = null;

                const customStylePrompt = project.colorStyle === 'CUSTOM'
                    ? project.customStylePrompt?.trim()
                    : undefined;
                let enhancedPrompt: string | undefined = undefined;
                let lightingInstructions: string | undefined = undefined;
                let referenceImages: ReferenceImageData[] = [];
                let activeProfiles: CharacterProfile[] = [];
                let sceneContext: SceneContext | null = null;
                let detectionConfidence = 0;
                let detectionResult: DetectionResult | null = null;

                if (project.doColorize && allProfiles.length > 0) {
                    logger.debug(`🔍 [BATCH] Detecting characters for page ${page.pageNumber}...`);

                    const strategy = selectCharacterStrategy(groundingEnabled, groundingSnapshot);
                    let usedGrounding = false;

                    if (strategy === 'grounding') {
                        const grounded = resolveGroundedProfiles(allProfiles, groundingSnapshot);
                        if (grounded.profiles.length > 0) {
                            usedGrounding = true;
                            activeProfiles = grounded.profiles;
                            sceneContext = grounded.sceneContext;
                            detectionConfidence = grounded.confidence;
                            logger.debug(`🧭 [GROUNDING] Using grounded profiles (${activeProfiles.length})`);
                        } else {
                            logger.debug('🧭 [GROUNDING] No grounded profiles; falling back to legacy detection.');
                        }
                    } else if (groundingEnabled) {
                        logger.debug('🧭 [GROUNDING] No grounding snapshot available; falling back to legacy detection.');
                    }

                    if (!usedGrounding) {
                        let detection: DetectionResult = {
                            characters: [],
                            sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
                            confidence: 0,
                        };
                        const cachedSignature = baseAnalysisData?.detectionMeta?.profilesSignature;
                        const canUseCache = Boolean(
                            baseAnalysisData?.detection?.characters?.length &&
                            cachedSignature &&
                            cachedSignature === profilesSignature
                        );

                        if (canUseCache) {
                            logger.debug('⚡ [CACHE] Using cached character detection');
                            detection = baseAnalysisData.detection!;
                        } else {
                            if (baseAnalysisData?.detection?.characters?.length && cachedSignature && cachedSignature !== profilesSignature) {
                                logger.debug('⚡ [CACHE] Detection cache invalidated (profile changes)');
                            }
                            detection = await detectActiveCharactersFromBase64(base64Image, allProfiles);

                            const shouldCacheDetection = (detection.confidence ?? 0) >= 0.4;
                            if (shouldCacheDetection) {
                                try {
                                    const mergedAnalysis = await mergeAnalysisDataForPage(page.id, {
                                        ...sanitizedAnalysisData,
                                        detection,
                                        detectionMeta: { profilesSignature },
                                    });
                                    await prisma.page.update({
                                        where: { id: page.id },
                                        data: {
                                            analysisData: toInputJsonValue(mergedAnalysis),
                                        },
                                    });
                                } catch (err) {
                                    logger.warn('⚠️ [CACHE] Failed to save detection cache:', err);
                                }
                            } else {
                                logger.warn('⚠️ [CACHE] Skipping detection cache (low confidence)');
                            }
                        }

                        detectionConfidence = detection.confidence ?? 0;
                        detectionResult = detection;
                        sceneContext = detection.sceneContext;
                        const useDetection = shouldUseDetection(detection);

                        if (useDetection) {
                            activeProfiles = filterActiveProfiles(allProfiles, detection.characters);
                        } else {
                            logger.debug(`⚠️ [BATCH] Skipping character profiles (confidence ${detectionConfidence})`);
                        }
                    }

                    if (sceneContext) {
                        lightingInstructions = buildLightingInstructions(sceneContext);
                    }

                    let characterRef: string | undefined;
                    const groundedPrompt = isCharacterGroundingEnabled()
                        ? await buildPaletteLockedPromptForPage(page.id)
                        : null;

                    if (groundedPrompt) {
                        characterRef = groundedPrompt;
                        logger.debug('[GROUNDING] Palette-locked prompt applied', { pageId: page.id });
                        if (activeProfiles.length > 0) {
                            const profilesWithRefs = applyReferenceFallbacks(activeProfiles, referenceFallbackMap);
                            const beforeRefs = activeProfiles.filter(profile => profile.referenceImageUrl).length;
                            const afterRefs = profilesWithRefs.filter(profile => profile.referenceImageUrl).length;
                            if (afterRefs > beforeRefs) {
                                logger.debug(`[REF_IMG] Applied ${afterRefs - beforeRefs} fallback reference images`);
                            }

                            const refData = await buildCharacterReferenceData(profilesWithRefs, referenceCache);
                            referenceImages = refData.referenceImages;
                            logger.debug(`🎨 [BATCH] Using ${activeProfiles.length} profiles for page ${page.pageNumber}`);
                        }
                    } else if (activeProfiles.length > 0) {
                        const profilesWithRefs = applyReferenceFallbacks(activeProfiles, referenceFallbackMap);
                        const beforeRefs = activeProfiles.filter(profile => profile.referenceImageUrl).length;
                        const afterRefs = profilesWithRefs.filter(profile => profile.referenceImageUrl).length;
                        if (afterRefs > beforeRefs) {
                            logger.debug(`[REF_IMG] Applied ${afterRefs - beforeRefs} fallback reference images`);
                        }

                        const refData = await buildCharacterReferenceData(profilesWithRefs, referenceCache);
                        characterRef = refData.prompt;
                        referenceImages = refData.referenceImages;
                        logger.debug(`🎨 [BATCH] Using ${activeProfiles.length} profiles for page ${page.pageNumber}`);
                    }

                    const promptParts = [characterRef, lightingInstructions].filter(Boolean);
                    if (promptParts.length > 0) {
                        enhancedPrompt = promptParts.join('\n\n');
                    }
                }

                const basePrompt = [customStylePrompt, enhancedPrompt].filter(Boolean).join('\n\n') || undefined;
                const shouldValidate = project.doColorize && activeProfiles.length > 0 && !!sceneContext && detectionConfidence >= 0.6;
                const strictPromptSuffix = `STRICT COLOR LOCKS:
- Do NOT change hue for hair/eyes/skin; only adjust brightness/saturation for lighting.
- Match profile colors exactly; use reference images if provided.
- If uncertain, prefer the profile color over artistic reinterpretation.`;

                const validateAndMaybeRetry = async (
                    initialResult: string,
                    rerun: (prompt: string) => Promise<string>
                ) => {
                    if (!shouldValidate || !sceneContext) {
                        return { result: initialResult, failed: false, issues: [] as string[], confidence: null, skipped: true, reason: 'preconditions' };
                    }

                    const validation = await validateColorization(
                        initialResult,
                        activeProfiles,
                        sceneContext
                    );

                    if (validation.skipped) {
                        return {
                            result: initialResult,
                            failed: false,
                            issues: [],
                            confidence: null,
                            skipped: true,
                            reason: validation.reason || 'skipped',
                        };
                    }

                    if (validation.valid || validation.confidence < 0.6) {
                        return { result: initialResult, failed: false, issues: validation.issues || [], confidence: validation.confidence, skipped: false, reason: null };
                    }

                    logger.warn(`⚠️ [BATCH_VALIDATE] Color mismatch detected (confidence ${validation.confidence}). Retrying...`);
                    const strictPrompt = `${basePrompt}\n\n${strictPromptSuffix}`;
                    const retryResult = await rerun(strictPrompt);

                    const retryValidation = await validateColorization(
                        retryResult,
                        activeProfiles,
                        sceneContext
                    );

                    if (retryValidation.skipped) {
                        return {
                            result: retryResult,
                            failed: false,
                            issues: [],
                            confidence: null,
                            skipped: true,
                            reason: retryValidation.reason || 'skipped',
                        };
                    }

                    if (!retryValidation.valid && retryValidation.confidence >= 0.6) {
                        logger.warn('❌ [BATCH_VALIDATE] Validation failed after retry');
                        return { result: retryResult, failed: true, issues: retryValidation.issues || [], confidence: retryValidation.confidence, skipped: false, reason: null };
                    }

                    return { result: retryResult, failed: false, issues: retryValidation.issues || [], confidence: retryValidation.confidence, skipped: false, reason: null };
                };

                if (project.doColorize && project.doTranslate) {
                    resultBase64 = await colorizeAndTranslatePage(
                        base64Image,
                        project.colorStyle as ColorStyle,
                        basePrompt,
                        project.targetLang,
                        project.resolution as Resolution,
                        effectiveAiModel,
                        false,
                        referenceImages
                    );
                    const validation = await validateAndMaybeRetry(
                        resultBase64,
                        (prompt) => colorizeAndTranslatePage(
                            base64Image,
                            project.colorStyle as ColorStyle,
                            prompt,
                            project.targetLang,
                            project.resolution as Resolution,
                            effectiveAiModel,
                            false,
                            referenceImages
                        )
                    );
                    resultBase64 = validation.result;
                    validationFailed = validation.failed;
                    validationIssues = validation.issues;
                    validationConfidence = validation.confidence;
                    validationSkipped = validation.skipped;
                    validationReason = validation.reason;
                } else if (project.doColorize) {
                    resultBase64 = await colorizePage(
                        base64Image,
                        project.colorStyle as ColorStyle,
                        basePrompt,
                        project.resolution as Resolution,
                        effectiveAiModel,
                        false,
                        referenceImages
                    );
                    const validation = await validateAndMaybeRetry(
                        resultBase64,
                        (prompt) => colorizePage(
                            base64Image,
                            project.colorStyle as ColorStyle,
                            prompt,
                            project.resolution as Resolution,
                            effectiveAiModel,
                            false,
                            referenceImages
                        )
                    );
                    resultBase64 = validation.result;
                    validationFailed = validation.failed;
                    validationIssues = validation.issues;
                    validationConfidence = validation.confidence;
                    validationSkipped = validation.skipped;
                    validationReason = validation.reason;
                } else if (project.doTranslate) {
                    resultBase64 = await translatePage(
                        base64Image,
                        project.targetLang,
                        project.resolution as Resolution,
                        effectiveAiModel
                    );
                } else {
                    throw new Error('No operation selected');
                }

                const outputMimeType = detectImageMimeFromBase64(resultBase64);
                if (!outputMimeType) {
                    throw new Error('Unsupported output image format');
                }

                const buffer = Buffer.from(resultBase64, 'base64');
                const filename = `processed-${page.pageNumber}-${Date.now()}.${extensionForImageMime(outputMimeType)}`;

                const uploadResult = await uploadFile(
                    buffer,
                    job.projectId,
                    filename,
                    outputMimeType
                );

                let translationQa: {
                    hasText?: boolean;
                    textLanguage?: string | null;
                    confidence?: number;
                    skipped?: boolean;
                    reason?: string;
                } | undefined;
                if (project.doTranslate) {
                    if (process.env.GEMINI_API_KEY) {
                        const translationAnalysis = await analyzePage(resultBase64);
                        translationQa = {
                            hasText: translationAnalysis.hasText,
                            textLanguage: translationAnalysis.textLanguage,
                            confidence: translationAnalysis.confidence,
                        };
                    } else {
                        translationQa = { skipped: true, reason: 'missing-gemini-key' };
                    }
                }

                const colorValidationData = project.doColorize ? {
                    valid: validationSkipped ? false : !validationFailed,
                    issues: validationIssues,
                    confidence: validationConfidence ?? 0,
                    skipped: validationSkipped,
                    reason: validationReason ?? undefined,
                } : undefined;

                const revision = {
                    id: randomUUID(),
                    createdAt: new Date().toISOString(),
                    source: 'batch',
                    settings: {
                        style: project.colorStyle,
                        targetLang: project.targetLang,
                        resolution: project.resolution,
                        aiModel: effectiveAiModel,
                        actions: { colorize: project.doColorize, translate: project.doTranslate },
                    },
                    colorizedUrl: project.doColorize ? uploadResult.url : null,
                    translatedUrl: project.doTranslate && !project.doColorize ? uploadResult.url : null,
                    combinedUrl: project.doColorize && project.doTranslate ? uploadResult.url : null,
                };

                const existingRevisions = Array.isArray(baseAnalysisData.revisions) ? baseAnalysisData.revisions : [];
                const nextRevisions = [revision, ...existingRevisions.filter(item => item.id !== revision.id)].slice(0, MAX_REVISIONS);

                const nextAnalysisData: AnalysisData = {
                    ...sanitizedAnalysisData,
                    detection: detectionResult ?? baseAnalysisData.detection,
                    detectionMeta: detectionResult ? { profilesSignature } : baseAnalysisData.detectionMeta,
                    qa: {
                        ...(baseAnalysisData.qa || {}),
                        colorValidation: colorValidationData ?? baseAnalysisData.qa?.colorValidation,
                        translation: translationQa ?? baseAnalysisData.qa?.translation,
                        lastCheckedAt: new Date().toISOString(),
                    },
                    revisions: nextRevisions,
                    currentRevisionId: revision.id,
                    processingError: null,
                };

                const finalStatus = 'COMPLETED';
                const validationMessage = validationFailed
                    ? `Color validation failed: ${validationIssues.join('; ') || 'color mismatch'}`
                    : null;

                const mergedAnalysisData = await mergeAnalysisDataForPage(page.id, nextAnalysisData);
                await prisma.page.update({
                    where: { id: page.id },
                    data: {
                        status: finalStatus,
                        colorizedUrl: revision.colorizedUrl,
                        translatedUrl: revision.translatedUrl,
                        combinedUrl: revision.combinedUrl,
                        processedAt: new Date(),
                        errorMessage: validationMessage,
                        analysisData: toInputJsonValue(mergedAnalysisData),
                    },
                });

                await prisma.project.update({
                    where: { id: job.projectId },
                    data: { processedPages: { increment: 1 } },
                });

                if (retryCount > 0) {
                    logger.debug(`✅ Page ${page.pageNumber} succeeded on retry ${retryCount}`);
                }

                return {
                    success: true,
                    pageId: page.id,
                    error: validationFailed ? validationMessage || 'Validation failed' : undefined,
                    retries: retryCount,
                };
            } catch (error: unknown) {
                const errorMsg = error instanceof Error ? error.message : String(error);
                const classification = classifyProcessingError(errorMsg);
                logger.error(`❌ Failed to process page ${page.pageNumber}:`, errorMsg);

                if (retryCount < MAX_RETRIES && classification.retryable) {
                    const delay = addJitter(RETRY_DELAY_BASE * Math.pow(2, retryCount));
                    logger.debug(`🔄 Auto-retrying page ${page.pageNumber} in ${(delay / 1000).toFixed(1)}s (attempt ${retryCount + 1}/${MAX_RETRIES})`);

                    await prisma.page.update({
                        where: { id: page.id },
                        data: {
                            status: 'PROCESSING',
                            errorMessage: `Auto-retrying (${retryCount + 1}/${MAX_RETRIES})...`,
                        },
                    });

                    await new Promise(resolve => setTimeout(resolve, delay));
                    return processPageWithRetry(page, retryCount + 1);
                }

                const errorPayload: AnalysisData['processingError'] = {
                    code: classification.code,
                    message: classification.message,
                    hint: classification.hint,
                    retryable: classification.retryable,
                    at: new Date().toISOString(),
                };

                const errorAnalysisData: AnalysisData = {
                    ...sanitizedAnalysisData,
                    processingError: errorPayload,
                };

                const mergedErrorAnalysis = await mergeAnalysisDataForPage(page.id, errorAnalysisData);
                await prisma.page.update({
                    where: { id: page.id },
                    data: {
                        status: 'FAILED',
                        errorMessage: retryCount > 0
                            ? `Failed after ${retryCount} retries: ${errorMsg}`
                            : errorMsg,
                        analysisData: toInputJsonValue(mergedErrorAnalysis),
                    },
                });

                return { success: false, pageId: page.id, error: errorMsg, retries: retryCount, errorDetails: classification };
            }
        };

        const processBatch = async (pages: typeof pagesToProcess, limit: number) => {
            const results: { success: boolean; pageId: string; error?: string; retries: number; errorDetails?: ProcessingErrorDetails }[] = [];

            for (let i = 0; i < pages.length; i += limit) {
                const jobState = await prisma.processingJob.findUnique({
                    where: { id: jobId },
                    select: { status: true },
                });
                if (!jobState || jobState.status === 'PAUSED') {
                    logger.debug('⏸️ [JOB] Pause detected, stopping batch loop.');
                    return { results, paused: true };
                }

                const batch = pages.slice(i, i + limit);
                logger.debug(`📦 Processing batch ${Math.floor(i / limit) + 1}/${Math.ceil(pages.length / limit)} (${batch.length} pages)`);

                const batchResults = await Promise.allSettled(
                    batch.map(page => processPageWithRetry(page, 0))
                );

                let batchSuccess = 0;
                let batchFail = 0;
                let lastErrorDetails: ProcessingErrorDetails | undefined;

                for (const result of batchResults) {
                    if (result.status === 'fulfilled') {
                        results.push(result.value);
                        if (result.value.success) {
                            batchSuccess += 1;
                        } else {
                            batchFail += 1;
                            if (result.value.errorDetails) {
                                lastErrorDetails = result.value.errorDetails;
                            }
                        }
                    } else {
                        batchFail += 1;
                        results.push({ success: false, pageId: 'unknown', error: result.reason?.message, retries: 0 });
                    }
                }

                runSuccessCount += batchSuccess;
                runFailCount += batchFail;
                jobProcessedCount += batchSuccess;

                const jobUpdate = {
                    processedPages: { increment: batchSuccess },
                    failedPages: { increment: batchFail },
                    ...(lastErrorDetails
                        ? { lastError: lastErrorDetails.message, lastErrorCode: lastErrorDetails.code }
                        : {}),
                };

                await prisma.processingJob.update({
                    where: { id: jobId },
                    data: jobUpdate,
                });
            }

            return { results, paused: false };
        };

        const { results, paused } = await processBatch(pagesToProcess, concurrency);

        if (paused) {
            return;
        }

        const totalRetries = results.reduce((sum, r) => sum + r.retries, 0);
        if (totalRetries > 0) {
            logger.debug(`📊 Processing complete. Total retries: ${totalRetries}`);
        }

        const jobStatus = jobProcessedCount > 0 ? 'COMPLETED' : 'FAILED';
        await prisma.processingJob.update({
            where: { id: jobId },
            data: {
                status: jobStatus,
                completedAt: new Date(),
            },
        });
        await syncProjectProcessingState(projectId);

        if (runSuccessCount > 0) {
            const creditsPerPage = getCreditsPerPage(project.resolution, effectiveAiModel);
            const totalCredits = runSuccessCount * creditsPerPage;

            await prisma.usageLog.create({
                data: {
                    userId: userId,
                    projectId: projectId,
                    ipAddress: 'system',
                    endpoint: 'process',
                    action: 'process_project',
                    credits: totalCredits,
                    success: true,
                },
            });

            if (!project.user.isUnlimited && totalCredits > 0) {
                const deduction = await prisma.user.updateMany({
                    where: { id: userId, credits: { gte: totalCredits } },
                    data: { credits: { decrement: totalCredits } },
                });

                if (deduction.count === 0) {
                    logger.error(`❌ Credit deduction failed for user ${userId} (needed ${totalCredits})`);
                }
            } else if (project.user.isUnlimited) {
                logger.debug(`♾️ Unlimited user ${userId}: 0 credits deducted for ${totalCredits} value work`);
            }

            const updatedUser = await prisma.user.findUnique({
                where: { id: userId },
                select: { credits: true, isUnlimited: true },
            });

            if (updatedUser && !updatedUser.isUnlimited) {
                const creditNotification = await checkAndNotifyCredits(
                    userId,
                    updatedUser.credits,
                    totalCredits
                );
                if (creditNotification) {
                    pushToSSE(userId, creditNotification);
                }
            }
        }

        try {
            const processingStatus = runFailCount === 0 ? 'completed' : (runSuccessCount > 0 ? 'completed' : 'failed');
            logger.debug(`📢 Sending ${processingStatus} notification for project ${project.name}`);
            const notification = await notifyProcessingStatus(
                userId,
                processingStatus,
                project.id,
                project.name,
                runSuccessCount,
                runFailCount > 0 ? `${runFailCount} pages failed to process` : undefined
            );
            if (notification) {
                pushToSSE(userId, notification);
                logger.debug('✅ Notification sent successfully');
            }
        } catch (notificationError) {
            logger.error('❌ Failed to send notification:', notificationError);
        }
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const classification = classifyProcessingError(errorMessage);
        logger.error('❌ [JOB] Processing job crashed:', errorMessage);
        await prisma.processingJob.update({
            where: { id: jobId },
            data: {
                status: 'FAILED',
                lastError: classification.message,
                lastErrorCode: classification.code,
                completedAt: new Date(),
            },
        });
        if (projectId) {
            await syncProjectProcessingState(projectId);
        }
    }
};

const scheduleProcessingJob = async (jobId: string, userId: string): Promise<'after' | 'inline'> => {
    if (USE_AFTER) {
        after(() => runProcessingJob(jobId, userId));
        return 'after';
    }

    await runProcessingJob(jobId, userId);
    return 'inline';
};

export async function POST(
    request: NextRequest,
    params: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await params.params;
        let body: unknown = {};
        try {
            body = await request.json();
        } catch {
            body = {};
        }

        const parseResult = ProcessBodySchema.safeParse(body);
        if (!parseResult.success) {
            return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
        }

        const { action = 'start', mode } = parseResult.data;

        const projectResult = await requireProject(projectId, userId, { include: { user: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }
        const { project } = projectResult;
        const userPlan = project.user.plan || 'FREE';
        const shouldValidatePlan = action !== 'pause';

        if (shouldValidatePlan) {
            if (project.colorStyle === 'CUSTOM' && userPlan !== 'PRO_PLUS') {
                return NextResponse.json(
                    { error: 'Custom style requires Pro+ plan' },
                    { status: 403 }
                );
            }

            if (!isResolutionAllowedForPlan(userPlan, project.resolution, project.aiModel)) {
                return NextResponse.json(
                    { error: 'Selected resolution/model is not available for your plan' },
                    { status: 403 }
                );
            }
        }

        if (action === 'pause') {
            const activeJob = await prisma.processingJob.findFirst({
                where: {
                    projectId,
                    status: { in: ['RUNNING', 'QUEUED'] },
                },
                orderBy: { createdAt: 'desc' },
            });

            if (!activeJob) {
                return NextResponse.json({ message: 'No active job to pause' });
            }

            await prisma.processingJob.update({
                where: { id: activeJob.id },
                data: { status: 'PAUSED' },
            });
            await syncProjectProcessingState(projectId);

            return NextResponse.json({ success: true, jobId: activeJob.id, status: 'PAUSED' });
        }

        if (action === 'resume') {
            const pausedJob = await prisma.processingJob.findFirst({
                where: {
                    projectId,
                    status: 'PAUSED',
                },
                orderBy: { createdAt: 'desc' },
            });

            if (!pausedJob) {
                return NextResponse.json({ message: 'No paused job to resume' });
            }

            await prisma.processingJob.update({
                where: { id: pausedJob.id },
                data: { status: 'RUNNING' },
            });
            await syncProjectProcessingState(projectId);

            const executionMode = await scheduleProcessingJob(pausedJob.id, userId);

            return NextResponse.json({
                success: true,
                jobId: pausedJob.id,
                status: 'RUNNING',
                executionMode,
            });
        }

        const processingMode = getProcessingMode(mode, action);

        const existingJob = await prisma.processingJob.findFirst({
            where: {
                projectId,
                status: { in: ['RUNNING', 'QUEUED'] },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (existingJob) {
            return NextResponse.json(
                { error: 'Processing already in progress', jobId: existingJob.id },
                { status: 409 }
            );
        }

        const pagesToProcess = await prisma.page.findMany({
            where: {
                projectId,
                ...getPageFilterForMode(processingMode),
            },
            orderBy: { pageNumber: 'asc' },
        });

        if (pagesToProcess.length === 0) {
            return NextResponse.json({ message: 'No pages to process' });
        }

        const effectiveAiModel = project.aiModel === 'PRO' || project.resolution !== 'HD' ? 'PRO' : 'FLASH';
        const creditsPerPage = getCreditsPerPage(project.resolution, effectiveAiModel);
        const estimatedCost = pagesToProcess.length * creditsPerPage;
        const userCredits = project.user.credits;
        const isUnlimited = project.user.isUnlimited;

        if (!isUnlimited && userCredits < estimatedCost) {
            logger.warn(`⛔ blocked processing: User ${userId} has ${userCredits} credits, needs ${estimatedCost}`);
            return NextResponse.json({
                error: 'Insufficient credits',
                required: estimatedCost,
                available: userCredits,
                shortfall: estimatedCost - userCredits,
            }, { status: 402 });
        }

        const job = await prisma.processingJob.create({
            data: {
                projectId,
                status: 'QUEUED',
                totalPages: pagesToProcess.length,
                metadata: { mode: processingMode },
            },
        });

        await syncProjectProcessingState(projectId);

        const executionMode = await scheduleProcessingJob(job.id, userId);

        return NextResponse.json({
            success: true,
            jobId: job.id,
            queued: pagesToProcess.length,
            mode: processingMode,
            executionMode,
        }, { status: 202 });

    } catch (error) {
        logger.error('Processing error:', error);
        return NextResponse.json(
            { error: 'Internal processing error' },
            { status: 500 }
        );
    }
}
