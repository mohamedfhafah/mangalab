import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { getFileAsBase64 } from '@/lib/storage';
import { ensurePanelsForPage } from '@/lib/characters/panel-segmentation';
import { ensureAppearancesForPage } from '@/lib/characters/instance-detection';
import { DEFAULT_EMBEDDING_MODEL, ensureAppearanceEmbeddingsForPage } from '@/lib/characters/embedding-extraction';
import { ensurePageOcr, associateBubblesToAppearances } from '@/lib/characters/ocr';
import { matchAppearancesForPage } from '@/lib/characters/appearance-matching';
import { applyConsistencySmoothingForPage } from '@/lib/characters/consistency-smoothing';
import { assignUnknownClustersForPage } from '@/lib/characters/unknown-clusters';
import { buildGroundingSnapshotForPage } from '@/lib/characters/grounding-snapshot';

const logger = createLogger('grounding-pipeline');
const CACHE_VERSION = 1;
const DEFAULT_MAX_ATTEMPTS = 3;

export type GroundingPipelineStatus = 'queued' | 'running' | 'completed' | 'failed' | 'skipped';

export type GroundingPipelineState = {
    status: GroundingPipelineStatus;
    attempts: number;
    cacheKey?: string;
    sourceUrl?: string | null;
    embeddingModel?: string;
    queuedAt?: string;
    startedAt?: string;
    completedAt?: string;
    lastError?: {
        message: string;
        at?: string;
    } | null;
    metrics?: {
        panelsCreated?: number;
        appearancesCreated?: number;
        embeddingsCreated?: number;
        ocrBubbles?: number;
        matchesUpdated?: number;
        smoothingUpdates?: number;
        unknownClustersAssigned?: number;
        panelsTotal?: number;
        appearancesTotal?: number;
        embeddingsTotal?: number;
    };
    timingsMs?: {
        panels?: number;
        appearances?: number;
        embeddings?: number;
        ocr?: number;
        matching?: number;
        smoothing?: number;
        clusters?: number;
        total?: number;
    };
    lastRunAt?: string;
};

export type GroundingPipelineResult = {
    status: GroundingPipelineStatus;
    cacheHit: boolean;
    attempts: number;
    metrics?: GroundingPipelineState['metrics'];
};

type GroundingPipelineInput = {
    pageId: string;
    base64Image?: string;
    sourceUrl?: string | null;
    cacheKey?: string;
    allowCache?: boolean;
    maxAttempts?: number;
};

const toInputJsonValue = (value: unknown): Prisma.InputJsonValue => (
    value as Prisma.InputJsonValue
);

const getSafeAnalysisData = (data: unknown): Record<string, unknown> => {
    if (data && typeof data === 'object' && !Array.isArray(data)) {
        return data as Record<string, unknown>;
    }
    return {};
};

const parsePipelineState = (data: unknown): GroundingPipelineState | null => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    return data as GroundingPipelineState;
};

const stripDataUrl = (value: string): string => {
    const marker = 'base64,';
    const index = value.indexOf(marker);
    return index === -1 ? value : value.slice(index + marker.length);
};

export const buildGroundingCacheKey = (base64: string, embeddingModel: string = DEFAULT_EMBEDDING_MODEL): string => {
    const cleaned = stripDataUrl(base64);
    const hash = createHash('sha1').update(cleaned).digest('hex');
    return `v${CACHE_VERSION}:${embeddingModel}:${hash}`;
};

const updatePipelineState = async (
    pageId: string,
    nextState: GroundingPipelineState,
    extras: { grounding?: unknown } = {}
): Promise<void> => {
    const page = await prisma.page.findUnique({
        where: { id: pageId },
        select: { analysisData: true },
    });

    const baseAnalysis = getSafeAnalysisData(page?.analysisData);
    await prisma.page.update({
        where: { id: pageId },
        data: {
            analysisData: toInputJsonValue({
                ...baseAnalysis,
                groundingPipeline: nextState,
                ...(extras.grounding ? { grounding: extras.grounding } : {}),
            }),
        },
    });
};

export async function queueGroundingPipelineForPage(
    pageId: string,
    options: { cacheKey?: string; sourceUrl?: string | null } = {}
): Promise<'queued' | 'skipped'> {
    const page = await prisma.page.findUnique({
        where: { id: pageId },
        select: { analysisData: true, originalUrl: true },
    });

    if (!page) return 'skipped';

    const baseAnalysis = getSafeAnalysisData(page.analysisData);
    const existing = parsePipelineState(baseAnalysis.groundingPipeline);
    if (existing) {
        if (existing.status === 'completed' && options.cacheKey && existing.cacheKey === options.cacheKey) {
            return 'skipped';
        }
        if (['queued', 'running'].includes(existing.status) && options.cacheKey && existing.cacheKey === options.cacheKey) {
            return 'skipped';
        }
    }

    const nextState: GroundingPipelineState = {
        status: 'queued',
        attempts: existing?.attempts ?? 0,
        cacheKey: options.cacheKey ?? existing?.cacheKey,
        sourceUrl: options.sourceUrl ?? existing?.sourceUrl ?? page.originalUrl,
        embeddingModel: DEFAULT_EMBEDDING_MODEL,
        queuedAt: new Date().toISOString(),
        lastError: null,
        metrics: existing?.metrics,
        timingsMs: existing?.timingsMs,
        lastRunAt: existing?.lastRunAt,
    };

    await updatePipelineState(pageId, nextState);
    return 'queued';
}

export async function runGroundingPipelineForPage(input: GroundingPipelineInput): Promise<GroundingPipelineResult> {
    const page = await prisma.page.findUnique({
        where: { id: input.pageId },
        select: { analysisData: true, originalUrl: true },
    });

    if (!page) {
        return { status: 'skipped', cacheHit: false, attempts: 0 };
    }

    const baseAnalysis = getSafeAnalysisData(page.analysisData);
    const existing = parsePipelineState(baseAnalysis.groundingPipeline);
    const attempts = (existing?.attempts ?? 0) + 1;
    const maxAttempts = input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

    if (attempts > maxAttempts) {
        logger.warn('🧭 [GROUNDING] Max attempts reached, skipping', { pageId: input.pageId, attempts });
        return { status: 'skipped', cacheHit: false, attempts };
    }

    let base64 = input.base64Image ?? '';
    const sourceUrl = input.sourceUrl ?? existing?.sourceUrl ?? page.originalUrl;
    if (!base64) {
        try {
            base64 = await getFileAsBase64(sourceUrl);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to load page image';
            await updatePipelineState(input.pageId, {
                status: 'failed',
                attempts,
                cacheKey: existing?.cacheKey,
                sourceUrl,
                embeddingModel: DEFAULT_EMBEDDING_MODEL,
                lastError: { message, at: 'load' },
                lastRunAt: new Date().toISOString(),
            });
            return { status: 'failed', cacheHit: false, attempts };
        }
    }

    const cacheKey = input.cacheKey ?? buildGroundingCacheKey(base64, DEFAULT_EMBEDDING_MODEL);
    const allowCache = input.allowCache ?? true;
    const cacheHit = Boolean(
        allowCache && existing?.status === 'completed' && existing.cacheKey === cacheKey
    );

    if (cacheHit) {
        logger.debug('🧭 [GROUNDING] Cache hit, skipping heavy steps', { pageId: input.pageId });
        return { status: 'skipped', cacheHit: true, attempts };
    }

    await updatePipelineState(input.pageId, {
        status: 'running',
        attempts,
        cacheKey,
        sourceUrl,
        embeddingModel: DEFAULT_EMBEDDING_MODEL,
        startedAt: new Date().toISOString(),
        lastError: null,
    });

    const timings: GroundingPipelineState['timingsMs'] = {};
    const metrics: GroundingPipelineState['metrics'] = {};
    const startedAt = Date.now();

    try {
        const panelStart = Date.now();
        metrics.panelsCreated = await ensurePanelsForPage(input.pageId, base64, sourceUrl);
        timings.panels = Date.now() - panelStart;

        const appearanceStart = Date.now();
        metrics.appearancesCreated = await ensureAppearancesForPage(input.pageId);
        timings.appearances = Date.now() - appearanceStart;

        const embeddingStart = Date.now();
        metrics.embeddingsCreated = await ensureAppearanceEmbeddingsForPage(input.pageId);
        timings.embeddings = Date.now() - embeddingStart;

        const ocrStart = Date.now();
        const bubbles = await ensurePageOcr(input.pageId, base64);
        metrics.ocrBubbles = bubbles.length;
        await associateBubblesToAppearances(input.pageId, bubbles);
        timings.ocr = Date.now() - ocrStart;

        const matchingStart = Date.now();
        metrics.matchesUpdated = await matchAppearancesForPage(input.pageId);
        timings.matching = Date.now() - matchingStart;

        const smoothingStart = Date.now();
        metrics.smoothingUpdates = await applyConsistencySmoothingForPage(input.pageId);
        timings.smoothing = Date.now() - smoothingStart;

        const clusterStart = Date.now();
        metrics.unknownClustersAssigned = await assignUnknownClustersForPage(input.pageId);
        timings.clusters = Date.now() - clusterStart;

        metrics.panelsTotal = await prisma.panel.count({ where: { pageId: input.pageId } });
        metrics.appearancesTotal = await prisma.characterAppearance.count({ where: { panel: { pageId: input.pageId } } });
        metrics.embeddingsTotal = await prisma.characterAppearance.count({
            where: { panel: { pageId: input.pageId }, embeddingId: { not: null } },
        });

        timings.total = Date.now() - startedAt;

        const groundingSnapshot = await buildGroundingSnapshotForPage(input.pageId, page.analysisData);
        await updatePipelineState(input.pageId, {
            status: 'completed',
            attempts,
            cacheKey,
            sourceUrl,
            embeddingModel: DEFAULT_EMBEDDING_MODEL,
            completedAt: new Date().toISOString(),
            metrics,
            timingsMs: timings,
            lastError: null,
            lastRunAt: new Date().toISOString(),
        }, groundingSnapshot ? { grounding: groundingSnapshot } : {});

        logger.debug('🧭 [GROUNDING] Pipeline completed', {
            pageId: input.pageId,
            metrics,
            timings,
        });

        return { status: 'completed', cacheHit: false, attempts, metrics };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown grounding error';
        timings.total = Date.now() - startedAt;

        await updatePipelineState(input.pageId, {
            status: 'failed',
            attempts,
            cacheKey,
            sourceUrl,
            embeddingModel: DEFAULT_EMBEDDING_MODEL,
            lastError: { message },
            metrics,
            timingsMs: timings,
            lastRunAt: new Date().toISOString(),
        });

        logger.warn('🧭 [GROUNDING] Pipeline failed', { pageId: input.pageId, error });
        return { status: 'failed', cacheHit: false, attempts, metrics };
    }
}
