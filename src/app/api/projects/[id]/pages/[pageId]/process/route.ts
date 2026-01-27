import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { colorizePage, translatePage, colorizeAndTranslatePage } from '@/lib/ai/gemini';
import { analyzePage } from '@/lib/ai/analysis';
import { withRateLimit } from '@/lib/security/rate-limit';
import { ColorStyle, Prisma, type CharacterProfile } from '@prisma/client';
import { getFileAsBase64, uploadFileForUser } from '@/lib/storage';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { detectImageMimeFromBase64, extensionForImageMime } from '@/lib/utils/image-mime';
import { getCreditsPerPage } from '@/lib/billing/pricing';
import { isResolutionAllowedForPlan } from '@/lib/processing/resolution';
import { randomUUID } from 'crypto';
import { classifyProcessingError } from '@/lib/processing/processing-errors';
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

const logger = createLogger('page-process');
const MAX_REVISIONS = 20;
const PROCESSING_ASYNC_MODE = process.env.PROCESSING_ASYNC_MODE || 'after';
const USE_AFTER = PROCESSING_ASYNC_MODE !== 'inline';
const GROUNDING_ASYNC_MODE = process.env.GROUNDING_ASYNC_MODE || 'after';
const USE_GROUNDING_AFTER = GROUNDING_ASYNC_MODE !== 'inline';
// ============ ZOD SCHEMA: Input validation ============

const ProcessSchema = z.object({
    prompt: z.string().max(1000, 'Prompt too long').optional(),
    style: z.enum(['ANIME', 'REALISTIC', 'SOFT', 'CUSTOM']).optional(),
    resolution: z.enum(['HD', 'HD_PLUS', 'FOUR_K']).optional(),
    aiModel: z.enum(['FLASH', 'PRO']).optional(),
    targetLang: z.string().trim().min(2).max(40).optional(), // e.g., 'en', 'ja', 'zh-CN', 'Traditional Chinese'
    actions: z.object({
        colorize: z.boolean().optional(),
        translate: z.boolean().optional(),
    }).optional(),
});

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

// ============ HELPER: Save processed image to disk ============

interface SaveImageResult {
    url: string;
    filepath: string;
}

/**
 * Uploads a generated image and returns the public URL.
 * Eliminates repeated file handling logic across colorize/translate/combined flows.
 */
async function saveProcessedImage(
    base64Data: string,
    userId: string,
    userPlan: string,
    projectId: string,
    pageNumber: number,
    type: 'colorized' | 'translated' | 'combined'
): Promise<SaveImageResult> {
    const outputMimeType = detectImageMimeFromBase64(base64Data);
    if (!outputMimeType) {
        throw new Error('Unsupported output image format');
    }
    const paddedPageNum = pageNumber.toString().padStart(4, '0');
    const filename = `page-${paddedPageNum}-${type}-${Date.now()}.${extensionForImageMime(outputMimeType)}`;
    const buffer = Buffer.from(base64Data, 'base64');
    const uploadResult = await uploadFileForUser(
        userId,
        buffer,
        projectId,
        filename,
        outputMimeType,
        { plan: userPlan }
    );

    return {
        url: uploadResult.url,
        filepath: uploadResult.pathname,
    };
}

// ============ MAIN: Process page endpoint ============

/**
 * Process a manga page with AI (colorize/translate).
 * 
 * PERFORMANCE: Uses Next.js after() to run AI processing in the background
 * after returning an immediate 202 Accepted response. This prevents Vercel
 * function timeouts for long-running AI operations (10-20s typical).
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    // Rate limit: AI processing is expensive
    const rateLimitError = await withRateLimit('/api/process');
    if (rateLimitError) return rateLimitError;

    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, pageId } = await params;

        // Validate input with Zod
        const body = await request.json();
        const parseResult = ProcessSchema.safeParse(body);
        if (!parseResult.success) {
            return NextResponse.json(
                {
                    error: 'Invalid input',
                    details: parseResult.error.issues.map(i => i.message)
                },
                { status: 400 }
            );
        }

        const { prompt, style, resolution, aiModel, actions, targetLang } = parseResult.data;

        // Verify project and page
        const projectResult = await requireProject(projectId, userId);
        if ('response' in projectResult) {
            return projectResult.response;
        }
        const { project } = projectResult;

        const page = await prisma.page.findFirst({
            where: { id: pageId, projectId },
        });

        if (!page) {
            return NextResponse.json({ error: 'Page not found' }, { status: 404 });
        }

        // Processing settings (override with body if provided)
        const currentStyle = (style as ColorStyle) || project.colorStyle;
        const currentResolution = resolution || project.resolution;
        const normalizedTargetLang = targetLang?.trim();
        const currentTargetLang = normalizedTargetLang || project.targetLang;
        const customPrompt = prompt;
        const requestedAiModel = aiModel || project.aiModel;
        const effectiveAiModel = currentResolution !== 'HD'
            ? 'PRO'
            : (requestedAiModel === 'PRO' ? 'PRO' : 'FLASH');

        // Determine actions
        // F4 FIX: Use correct schema field names (doColorize/doTranslate, not colorize/translate)
        const shouldColorize = actions?.colorize ?? Boolean(project.doColorize);
        const shouldTranslate = actions?.translate ?? Boolean(project.doTranslate);

        // ============ CRITICAL: Credit Check & Deduction ============
        const CREDIT_COST = getCreditsPerPage(currentResolution, effectiveAiModel);

        // Fetch user with credit info
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { credits: true, isUnlimited: true, plan: true }
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        if (currentStyle === 'CUSTOM' && user.plan !== 'PRO_PLUS') {
            return NextResponse.json(
                { error: 'Custom style requires Pro+ plan' },
                { status: 403 }
            );
        }

        if (!isResolutionAllowedForPlan(user.plan || 'FREE', currentResolution, effectiveAiModel)) {
            return NextResponse.json(
                { error: 'Selected resolution/model is not available for your plan' },
                { status: 403 }
            );
        }

        // Check if user has credits (unless unlimited)
        if (!user.isUnlimited && user.credits < CREDIT_COST) {
            return NextResponse.json(
                {
                    error: 'Insufficient credits',
                    required: CREDIT_COST,
                    available: user.credits,
                    message: 'Purchase more credits to continue processing'
                },
                { status: 402 } // Payment Required
            );
        }

        // Atomic credit deduction BEFORE processing starts
        // This prevents race conditions and ensures payment before work
        if (!user.isUnlimited) {
            const deductResult = await prisma.user.updateMany({
                where: {
                    id: userId,
                    credits: { gte: CREDIT_COST } // Re-check balance atomically
                },
                data: {
                    credits: { decrement: CREDIT_COST }
                }
            });

            // If no rows updated, user ran out of credits (race condition)
            if (deductResult.count === 0) {
                return NextResponse.json(
                    { error: 'Insufficient credits - please try again' },
                    { status: 402 }
                );
            }

            logger.debug(`💰 Deducted ${CREDIT_COST} credits from user ${userId} for page ${pageId}`);
        }

        // Set status to processing immediately
        await prisma.page.update({
            where: { id: pageId },
            data: { status: 'PROCESSING', errorMessage: null },
        });
        await syncProjectProcessingState(projectId);

        // Prepare source URL (Smart Layering)
        let sourceUrl = page.originalUrl;
        if (shouldTranslate && !shouldColorize && page.colorizedUrl) {
            sourceUrl = page.colorizedUrl;
        } else if (shouldColorize && !shouldTranslate && page.translatedUrl) {
            sourceUrl = page.translatedUrl;
        }

        const scheduleGroundingPipeline = async (
            base64Image: string,
            options: { forceInline?: boolean } = {}
        ): Promise<'after' | 'inline'> => {
            const cacheKey = buildGroundingCacheKey(base64Image);
            await queueGroundingPipelineForPage(pageId, { cacheKey, sourceUrl });

            if (USE_GROUNDING_AFTER && !options.forceInline) {
                after(() => runGroundingPipelineForPage({ pageId }));
                return 'after';
            }

            await runGroundingPipelineForPage({ pageId, base64Image, sourceUrl, cacheKey });
            return 'inline';
        };

        const runProcessing = async () => {
            const baseAnalysisData: AnalysisData = (page.analysisData && typeof page.analysisData === 'object' && !Array.isArray(page.analysisData))
                ? (page.analysisData as AnalysisData)
                : {};
            const sanitizedAnalysisData: AnalysisData = {
                ...baseAnalysisData,
                processingError: null,
            };
            let detectionResult: DetectionResult | null = null;
            let profilesSignature = '';

            try {
                // F3 FIX: Use getFileAsBase64 which handles both local files and Vercel Blob URLs
                const base64Image = await getFileAsBase64(sourceUrl);
                const groundingEnabled = isCharacterGroundingEnabled();
                let groundingSnapshot = groundingEnabled
                    ? parseGroundingSnapshot(sanitizedAnalysisData?.grounding)
                    : null;

                if (groundingEnabled) {
                    const hasSnapshot = Boolean(groundingSnapshot && groundingSnapshot.characterIds.length > 0);
                    let forceInline = false;
                    if (!hasSnapshot && shouldColorize) {
                        const matchedCount = await prisma.characterAppearance.count({
                            where: {
                                panel: { pageId },
                                status: 'MATCHED',
                                seriesCharacterId: { not: null },
                            },
                        });
                        forceInline = matchedCount === 0;
                    }

                    try {
                        const mode = await scheduleGroundingPipeline(base64Image, { forceInline });
                        if (mode === 'after') {
                            logger.debug('[GROUNDING] Pipeline queued for page', pageId);
                        }
                        if (forceInline) {
                            logger.debug('[GROUNDING] Pipeline ran inline for page', pageId);
                        }
                    } catch (err) {
                        logger.warn('[GROUNDING] Pipeline scheduling failed', err);
                    }

                    if (!hasSnapshot) {
                        const snapshot = await buildGroundingSnapshotForPage(pageId, sanitizedAnalysisData);
                        if (snapshot) {
                            groundingSnapshot = snapshot;
                            if (!forceInline) {
                                const merged = await mergeAnalysisDataForPage(pageId, {
                                    ...sanitizedAnalysisData,
                                    grounding: snapshot,
                                });
                                await prisma.page.update({
                                    where: { id: pageId },
                                    data: { analysisData: merged as Prisma.InputJsonValue },
                                });
                            }
                        }
                    }
                }
                let outputBase64 = '';

                let colorizedUrl = page.colorizedUrl;
                let translatedUrl = page.translatedUrl;
                let combinedUrl = page.combinedUrl;
                // NEW: Character Profile Integration
                const projectStylePrompt = currentStyle === 'CUSTOM'
                    ? project.customStylePrompt?.trim()
                    : undefined;
                const baseCustomPrompt = [projectStylePrompt, customPrompt].filter(Boolean).join('\n\n');
                let enhancedPrompt = baseCustomPrompt;
                let lightingInstructions: string | undefined = undefined;
                let activeProfiles: CharacterProfile[] = [];
                let sceneContext: SceneContext | null = null;
                let referenceImages: ReferenceImageData[] = [];
                let validationFailed = false;
                let validationIssues: string[] = [];
                let validationConfidence: number | null = null;
                let validationSkipped = true;
                let validationReason: string | null = null;
                let detectionConfidence = 0;

                logger.debug('\n\n🎨🎨🎨 [COLORIZE] === Character Profile Integration ===');
                logger.debug(`🎨 [COLORIZE] Project ID: ${projectId}`);
                logger.debug(`🎨 [COLORIZE] Page ID: ${pageId}`);
                logger.debug(`🎨 [COLORIZE] Should colorize: ${shouldColorize}`);

                // Get character profiles for this project
                logger.debug('🎨 [COLORIZE] Loading character profiles from DB...');
                logger.debug('🎨 [COLORIZE] prisma.characterProfile exists:', typeof prisma.characterProfile);

                let allProfiles: CharacterProfile[] = [];
                try {
                    allProfiles = await prisma.characterProfile.findMany({
                        where: { projectId },
                    });
                    logger.debug(`✅ [COLORIZE] Loaded ${allProfiles.length} character profiles`);
                    if (allProfiles.length > 0) {
                        logger.debug('🎨 [COLORIZE] Profiles:', allProfiles.map(p => ({ name: p.name, hair: p.hairColor })));
                    }
                } catch (profileErr) {
                    logger.error('❌ [COLORIZE] Failed to load profiles:', profileErr);
                }
                profilesSignature = buildProfilesSignature(allProfiles);
                const referenceCache: ReferenceImageCache = new Map();
                let referenceFallbackMap: ReferenceFallbackMap = new Map();
                try {
                    const referenceSources = await prisma.projectReference.findMany({
                        where: { projectId },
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
                    logger.warn('⚠️ [COLORIZE] Failed to load reference images:', err);
                }

                if (allProfiles.length > 0 && shouldColorize) {
                    // C FIX: Check cache first to avoid redundant detection
                    const cachedData = sanitizedAnalysisData;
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
                        const cachedSignature = cachedData?.detectionMeta?.profilesSignature;
                        const canUseCache = Boolean(
                            cachedData?.detection?.characters?.length &&
                            cachedSignature &&
                            cachedSignature === profilesSignature
                        );

                        if (canUseCache) {
                            logger.debug('⚡ [CACHE] Using cached character detection');
                            detection = cachedData!.detection!;
                        } else {
                            if (cachedData?.detection?.characters?.length && cachedSignature && cachedSignature !== profilesSignature) {
                                logger.debug('⚡ [CACHE] Detection cache invalidated (profile changes)');
                            }
                            // Step 1: Detect active characters on this page (using base64 we already have)
                            logger.debug('🔍 [COLORIZE] Step 1: Detecting characters in image...');
                            detection = await detectActiveCharactersFromBase64(base64Image, allProfiles);

                            const shouldCacheDetection = (detection.confidence ?? 0) >= 0.4;
                            if (shouldCacheDetection) {
                                try {
                                    const mergedAnalysis = await mergeAnalysisDataForPage(pageId, {
                                        ...(cachedData || {}),
                                        detection,
                                        detectionMeta: { profilesSignature },
                                    });
                                    await prisma.page.update({
                                        where: { id: pageId },
                                        data: { analysisData: mergedAnalysis as Prisma.InputJsonValue },
                                    });
                                    logger.debug('💾 [CACHE] Saved detection result to database');
                                } catch (err) {
                                    logger.warn('⚠️ [CACHE] Failed to save detection cache:', err);
                                }
                            } else {
                                logger.warn('⚠️ [CACHE] Skipping detection cache (low confidence)');
                            }
                        }

                        logger.debug('🔍 [COLORIZE] Detection result:', JSON.stringify(detection, null, 2));
                        logger.debug(`🔍 [COLORIZE] Characters detected: ${detection.characters.join(', ') || 'NONE'}`);
                        logger.debug(`🔍 [COLORIZE] Scene: ${detection.sceneContext.lighting} / ${detection.sceneContext.mood}`);
                        logger.debug(`🔍 [COLORIZE] Confidence: ${detection.confidence}`);
                        detectionConfidence = detection.confidence ?? 0;
                        detectionResult = detection;
                        sceneContext = detection.sceneContext;

                        // Step 2: Filter to only relevant profiles (max 4)
                        logger.debug('🔍 [COLORIZE] Step 2: Filtering to active profiles...');
                        const useDetection = shouldUseDetection(detection);
                        if (useDetection) {
                            activeProfiles = filterActiveProfiles(allProfiles, detection.characters);
                            logger.debug(`🔍 [COLORIZE] Active profiles: ${activeProfiles.length} / ${allProfiles.length}`);
                            logger.debug('🔍 [COLORIZE] Active names:', activeProfiles.map(p => p.name));
                        } else {
                            logger.debug(`⚠️ [COLORIZE] Skipping character profiles (confidence ${detectionConfidence})`);
                        }
                    }

                    // Step 3: Build enhanced prompt with character colors AND reference images
                    logger.debug('🔍 [COLORIZE] Step 3: Building enhanced prompt...');

                    let characterRef: string;
                    const groundedPrompt = isCharacterGroundingEnabled()
                        ? await buildPaletteLockedPromptForPage(pageId)
                        : null;

                    if (groundedPrompt) {
                        characterRef = groundedPrompt;
                        logger.debug('[GROUNDING] Palette-locked prompt applied', { pageId });
                        if (activeProfiles.length > 0) {
                            const profilesWithRefs = applyReferenceFallbacks(activeProfiles, referenceFallbackMap);
                            const beforeRefs = activeProfiles.filter(profile => profile.referenceImageUrl).length;
                            const afterRefs = profilesWithRefs.filter(profile => profile.referenceImageUrl).length;
                            if (afterRefs > beforeRefs) {
                                logger.debug(`[REF_IMG] Applied ${afterRefs - beforeRefs} fallback reference images`);
                            }
                            const refData = await buildCharacterReferenceData(profilesWithRefs, referenceCache);
                            referenceImages = refData.referenceImages;
                        }
                    } else {
                        const profilesWithRefs = applyReferenceFallbacks(activeProfiles, referenceFallbackMap);
                        const beforeRefs = activeProfiles.filter(profile => profile.referenceImageUrl).length;
                        const afterRefs = profilesWithRefs.filter(profile => profile.referenceImageUrl).length;
                        if (afterRefs > beforeRefs) {
                            logger.debug(`[REF_IMG] Applied ${afterRefs - beforeRefs} fallback reference images`);
                        }

                        const refData = await buildCharacterReferenceData(profilesWithRefs, referenceCache);
                        characterRef = refData.prompt;
                        referenceImages = refData.referenceImages;
                    }

                    if (sceneContext) {
                        lightingInstructions = buildLightingInstructions(sceneContext);
                    }

                    const promptParts = [characterRef, lightingInstructions, enhancedPrompt].filter(Boolean);
                    enhancedPrompt = promptParts.join('\n\n');

                    logger.debug('\n📝 [COLORIZE] === ENHANCED PROMPT ===');
                    logger.debug(enhancedPrompt.substring(0, 800) + '...');
                    logger.debug('📝 [COLORIZE] === END PROMPT ===\n');
                } else {
                    logger.debug('⚠️ [COLORIZE] No profiles OR not colorizing:');
                    logger.debug(`   - Profiles count: ${allProfiles.length}`);
                    logger.debug(`   - shouldColorize: ${shouldColorize}`);
                    logger.debug('⚠️ [COLORIZE] Will colorize WITHOUT character profiles (colors may be inconsistent)');
                }

                const shouldValidate = shouldColorize && activeProfiles.length > 0 && !!sceneContext && detectionConfidence >= 0.6;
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

                    logger.debug('🔍 [VALIDATE] Validating colorization...');
                    const validation = await validateColorization(
                        initialResult,
                        activeProfiles,
                        sceneContext
                    );

                    if (validation.skipped) {
                        logger.warn('⚠️ [VALIDATE] Validation skipped.');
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
                        logger.debug('✅ [VALIDATE] Passed or low confidence.');
                        return { result: initialResult, failed: false, issues: validation.issues || [], confidence: validation.confidence, skipped: false, reason: null };
                    }

                    logger.warn(`⚠️ [VALIDATE] Color mismatch detected (confidence ${validation.confidence}). Retrying with strict prompt...`);
                    const strictPrompt = `${enhancedPrompt}\n\n${strictPromptSuffix}`;
                    const retryResult = await rerun(strictPrompt);

                    const retryValidation = await validateColorization(
                        retryResult,
                        activeProfiles,
                        sceneContext
                    );

                    if (retryValidation.skipped) {
                        logger.warn('⚠️ [VALIDATE] Validation skipped after retry.');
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
                        logger.warn('❌ [VALIDATE] Validation failed after retry');
                        return { result: retryResult, failed: true, issues: retryValidation.issues || [], confidence: retryValidation.confidence, skipped: false, reason: null };
                    }

                    logger.debug('✅ [VALIDATE] Retry succeeded.');
                    return { result: retryResult, failed: false, issues: retryValidation.issues || [], confidence: retryValidation.confidence, skipped: false, reason: null };
                };

                // Process based on action type
                if (shouldColorize && shouldTranslate) {
                    // Combined: colorize + translate in one call
                    let resultBase64 = await colorizeAndTranslatePage(
                        base64Image, currentStyle, enhancedPrompt, currentTargetLang, currentResolution, effectiveAiModel, false, referenceImages
                    );
                    const validation = await validateAndMaybeRetry(
                        resultBase64,
                        (prompt) => colorizeAndTranslatePage(
                            base64Image, currentStyle, prompt, currentTargetLang, currentResolution, effectiveAiModel, false, referenceImages
                        )
                    );
                    resultBase64 = validation.result;
                    validationFailed = validation.failed;
                    validationIssues = validation.issues;
                    validationConfidence = validation.confidence;
                    validationSkipped = validation.skipped;
                    validationReason = validation.reason;
                    outputBase64 = resultBase64;
                    const saved = await saveProcessedImage(resultBase64, userId, user.plan, projectId, page.pageNumber, 'combined');
                    combinedUrl = saved.url;

                } else if (shouldColorize) {
                    // Colorize only (or layering on top of existing translation)
                    let resultBase64 = await colorizePage(
                        base64Image, currentStyle, enhancedPrompt, currentResolution, effectiveAiModel, false, referenceImages
                    );
                    const validation = await validateAndMaybeRetry(
                        resultBase64,
                        (prompt) => colorizePage(
                            base64Image, currentStyle, prompt, currentResolution, effectiveAiModel, false, referenceImages
                        )
                    );
                    resultBase64 = validation.result;
                    validationFailed = validation.failed;
                    validationIssues = validation.issues;
                    validationConfidence = validation.confidence;
                    validationSkipped = validation.skipped;
                    validationReason = validation.reason;
                    outputBase64 = resultBase64;
                    const isLayering = !!page.translatedUrl;
                    const saved = await saveProcessedImage(
                        resultBase64, userId, user.plan, projectId, page.pageNumber, isLayering ? 'combined' : 'colorized'
                    );
                    if (isLayering) { combinedUrl = saved.url; } else { colorizedUrl = saved.url; }

                } else if (shouldTranslate) {
                    // Translate only (or layering on top of existing colorization)
                    const resultBase64 = await translatePage(
                        base64Image, currentTargetLang, currentResolution, effectiveAiModel
                    );
                    outputBase64 = resultBase64;
                    const isLayering = !!page.colorizedUrl;
                    const saved = await saveProcessedImage(
                        resultBase64, userId, user.plan, projectId, page.pageNumber, isLayering ? 'combined' : 'translated'
                    );
                    if (isLayering) { combinedUrl = saved.url; } else { translatedUrl = saved.url; }
                }

                let translationQa: {
                    hasText?: boolean;
                    textLanguage?: string | null;
                    confidence?: number;
                    skipped?: boolean;
                    reason?: string;
                } | undefined;
                if (shouldTranslate) {
                    if (process.env.GEMINI_API_KEY) {
                        const translationAnalysis = await analyzePage(outputBase64 || base64Image);
                        translationQa = {
                            hasText: translationAnalysis.hasText,
                            textLanguage: translationAnalysis.textLanguage,
                            confidence: translationAnalysis.confidence,
                        };
                    } else {
                        translationQa = { skipped: true, reason: 'missing-gemini-key' };
                    }
                }

                const colorValidationData = shouldColorize ? {
                    valid: validationSkipped ? false : !validationFailed,
                    issues: validationIssues,
                    confidence: validationConfidence ?? 0,
                    skipped: validationSkipped,
                    reason: validationReason ?? undefined,
                } : undefined;

                const revision = {
                    id: randomUUID(),
                    createdAt: new Date().toISOString(),
                    source: customPrompt ? 'magic' : 'manual',
                    settings: {
                        style: currentStyle,
                        targetLang: currentTargetLang,
                        resolution: currentResolution,
                        aiModel: effectiveAiModel,
                        prompt: customPrompt,
                        actions: { colorize: shouldColorize, translate: shouldTranslate },
                    },
                    colorizedUrl: colorizedUrl || null,
                    translatedUrl: translatedUrl || null,
                    combinedUrl: combinedUrl || null,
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

                // Mark as completed (validation issues are surfaced via QA flags)
                const mergedAnalysisData = await mergeAnalysisDataForPage(pageId, nextAnalysisData);
                await prisma.page.update({
                    where: { id: pageId },
                    data: {
                        status: finalStatus,
                        colorizedUrl: revision.colorizedUrl,
                        translatedUrl: revision.translatedUrl,
                        combinedUrl: revision.combinedUrl,
                        processedAt: new Date(),
                        errorMessage: validationMessage,
                        analysisData: mergedAnalysisData as Prisma.InputJsonValue,
                    },
                });
                await syncProjectProcessingState(projectId);

                logger.debug(`✅ Background processing completed for page ${pageId}`);

            } catch (error: unknown) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                logger.error(`❌ Background processing failed for page ${pageId}:`, errorMessage);

                const classification = classifyProcessingError(errorMessage);
                const errorAnalysisData: AnalysisData = {
                    ...sanitizedAnalysisData,
                    detection: detectionResult ?? baseAnalysisData.detection,
                    detectionMeta: detectionResult ? { profilesSignature } : baseAnalysisData.detectionMeta,
                    processingError: {
                        code: classification.code,
                        message: classification.message,
                        hint: classification.hint,
                        retryable: classification.retryable,
                        at: new Date().toISOString(),
                    },
                };

                const mergedErrorAnalysis = await mergeAnalysisDataForPage(pageId, errorAnalysisData);
                await prisma.page.update({
                    where: { id: pageId },
                    data: {
                        status: 'FAILED',
                        errorMessage,
                        analysisData: mergedErrorAnalysis as Prisma.InputJsonValue,
                    },
                });
                await syncProjectProcessingState(projectId);
            }
        };

        if (USE_AFTER) {
            // Queue background processing - runs after response is sent
            after(runProcessing);

            return NextResponse.json(
                { success: true, message: 'Processing started', pageId, executionMode: 'after' },
                { status: 202 }
            );
        }

        await runProcessing();

        return NextResponse.json(
            { success: true, message: 'Processing completed', pageId, executionMode: 'inline' }
        );

    } catch (error) {
        logger.error('Process endpoint error:', error);
        return NextResponse.json({ error: 'Failed to start processing' }, { status: 500 });
    }
}
