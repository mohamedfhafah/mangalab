import { JobStatus, type CharacterPalette } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { searchCharactersOnline, type SearchMediaType } from '@/lib/characters/character-search';
import { normalizeProfileInput, type CharacterSource, type NormalizedCharacterProfile } from '@/lib/characters/character-profile';
import { withRetry } from '@/lib/ai/character-detection/support';
import { confirmPalette, inferPaletteCandidatesForSeries } from '@/lib/characters/palette-inference';
import { getFileAsBase64 } from '@/lib/storage';
import {
    DEFAULT_EMBEDDING_MODEL_V1,
    DEFAULT_EMBEDDING_MODEL_V2,
    extractAppearanceEmbedding,
    resolveAppearanceEmbeddingModel,
} from '@/lib/characters/embedding-extraction';
import { storeEmbedding } from '@/lib/characters/embedding-store';

const logger = createLogger('series-bootstrap');

export const SERIES_BOOTSTRAP_ENV = 'AUTO_SERIES_BOOTSTRAP';

const BOOTSTRAP_MAX_CHARACTERS = 10;
const BOOTSTRAP_MEDIA_TYPE: SearchMediaType = 'auto';
const BOOTSTRAP_USE_IMAGE_COLORS = true;
const BOOTSTRAP_REFERENCE_CONFIDENCE = 0.7;
const TEXT_PALETTE_BASE_CONFIDENCE = 0.35;
const TEXT_PALETTE_CONFIDENCE_STEP = 0.1;
const TEXT_PALETTE_MAX_CONFIDENCE = 0.65;

export function isSeriesBootstrapEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
    const flag = env[SERIES_BOOTSTRAP_ENV];
    if (flag === undefined) return true;
    return flag === 'true';
}

export async function shouldQueueSeriesBootstrap(seriesId: string, options?: { force?: boolean }): Promise<boolean> {
    const [characterCount, inProgress] = await Promise.all([
        prisma.seriesCharacter.count({ where: { seriesId } }),
        prisma.seriesBootstrapJob.findFirst({
            where: {
                seriesId,
                status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
            },
            select: { id: true },
        }),
    ]);

    if (characterCount > 0 && !options?.force) return false;
    return !inProgress;
}

export async function queueSeriesBootstrapJob(params: {
    seriesId: string;
    projectId?: string | null;
    force?: boolean;
}): Promise<{ id: string } | null> {
    const shouldQueue = await shouldQueueSeriesBootstrap(params.seriesId, { force: params.force });
    if (!shouldQueue) return null;

    const job = await prisma.seriesBootstrapJob.create({
        data: {
            seriesId: params.seriesId,
            projectId: params.projectId ?? null,
            status: JobStatus.QUEUED,
            metadata: {
                phase: 0,
                note: params.force ? 'Manual bootstrap queued' : 'Auto-bootstrap queued',
                force: Boolean(params.force),
            },
        },
        select: { id: true },
    });

    logger.info('Bootstrap job queued', {
        jobId: job.id,
        seriesId: params.seriesId,
        projectId: params.projectId ?? null,
        force: Boolean(params.force),
    });

    return job;
}

function buildNameKey(value: string): string {
    if (!value) return '';
    const normalized = typeof value.normalize === 'function'
        ? value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        : value;
    return normalized.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function mergeAliases(existing: string[], incoming: string[], canonical: string): string[] {
    const canonicalKey = canonical.toLowerCase();
    const merged = new Map<string, string>();

    const add = (alias?: string) => {
        if (!alias) return;
        const trimmed = alias.trim();
        if (!trimmed) return;
        const key = trimmed.toLowerCase();
        if (key === canonicalKey) return;
        if (merged.has(key)) return;
        if (merged.size >= 10) return;
        merged.set(key, trimmed);
    };

    existing.forEach(add);
    incoming.forEach(add);

    return Array.from(merged.values());
}

function mergeSources(
    existing?: CharacterSource[] | null,
    incoming?: CharacterSource[] | null
): CharacterSource[] | undefined {
    const list = existing ? [...existing] : [];
    const seen = new Set(list.map(source => `${source.source.toLowerCase()}|${source.url || ''}`));

    for (const source of incoming || []) {
        const key = `${source.source.toLowerCase()}|${source.url || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push(source);
    }

    return list.length ? list : undefined;
}

function selectColorField(
    existing: NormalizedCharacterProfile,
    incoming: NormalizedCharacterProfile,
    field: 'hairColor' | 'eyeColor' | 'skinTone' | 'outfits'
): { value: NormalizedCharacterProfile[typeof field]; explicit: boolean } {
    const existingExplicit = existing.colorMeta[field]?.explicit;
    const incomingExplicit = incoming.colorMeta[field]?.explicit;

    if (existingExplicit && !incomingExplicit) {
        return { value: existing[field], explicit: true };
    }
    if (incomingExplicit && !existingExplicit) {
        return { value: incoming[field], explicit: true };
    }

    return { value: existing[field], explicit: Boolean(existingExplicit || incomingExplicit) };
}

function countExplicitColors(profile: NormalizedCharacterProfile): number {
    return Number(profile.colorMeta.hairColor.explicit)
        + Number(profile.colorMeta.eyeColor.explicit)
        + Number(profile.colorMeta.skinTone.explicit)
        + Number(profile.colorMeta.outfits.explicit);
}

function buildReferenceLabel(profile: NormalizedCharacterProfile): string {
    const source = profile.sources?.[0]?.source?.trim();
    if (!source) return 'bootstrap:search';
    return `bootstrap:${source}`;
}

const selectBestPalette = (palettes: CharacterPalette[]): CharacterPalette | null => {
    if (palettes.length === 0) return null;
    const sorted = [...palettes].sort((a, b) => {
        const confidenceDiff = (b.confidence ?? 0) - (a.confidence ?? 0);
        if (confidenceDiff !== 0) return confidenceDiff;
        return b.createdAt.getTime() - a.createdAt.getTime();
    });
    return sorted[0];
};

async function syncProjectProfilesFromSeries(params: {
    projectId: string;
    seriesId: string;
    normalizedProfiles: NormalizedCharacterProfile[];
}): Promise<{
    projectId: string;
    created: number;
    skippedExisting: number;
    skippedNoPalette: number;
    skippedProject: boolean;
    reason?: string;
    finishedAt: string;
}> {
    const project = await prisma.project.findFirst({
        where: { id: params.projectId, seriesId: params.seriesId },
        select: { id: true },
    });

    if (!project) {
        return {
            projectId: params.projectId,
            created: 0,
            skippedExisting: 0,
            skippedNoPalette: 0,
            skippedProject: true,
            reason: 'project_missing_or_series_mismatch',
            finishedAt: new Date().toISOString(),
        };
    }

    const existingProfiles = await prisma.characterProfile.findMany({
        where: { projectId: params.projectId },
        select: { name: true },
    });
    const existingKeys = new Set(existingProfiles.map(profile => buildNameKey(profile.name)));

    const seriesCharacters = await prisma.seriesCharacter.findMany({
        where: { seriesId: params.seriesId },
        select: { id: true, name: true, description: true, aliases: true, features: true },
    });
    const seriesCharacterIds = seriesCharacters.map(character => character.id);

    const palettes = await prisma.characterPalette.findMany({
        where: {
            seriesCharacterId: { in: seriesCharacterIds },
            variantId: null,
        },
    });
    const palettesByCharacter = new Map<string, CharacterPalette[]>();
    for (const palette of palettes) {
        if (!palette.seriesCharacterId) continue;
        const list = palettesByCharacter.get(palette.seriesCharacterId) ?? [];
        list.push(palette);
        palettesByCharacter.set(palette.seriesCharacterId, list);
    }

    const bestPaletteByCharacter = new Map<string, CharacterPalette>();
    for (const [characterId, list] of palettesByCharacter.entries()) {
        const best = selectBestPalette(list);
        if (best) {
            bestPaletteByCharacter.set(characterId, best);
        }
    }

    const referenceAssets = await prisma.referenceAsset.findMany({
        where: {
            seriesId: params.seriesId,
            seriesCharacterId: { in: seriesCharacterIds },
        },
        select: { seriesCharacterId: true, imageUrl: true, confidence: true },
    });
    const referenceByCharacter = new Map<string, { imageUrl: string; confidence: number }>();
    for (const asset of referenceAssets) {
        if (!asset.seriesCharacterId) continue;
        const confidence = asset.confidence ?? 1;
        const existing = referenceByCharacter.get(asset.seriesCharacterId);
        if (!existing || confidence > existing.confidence) {
            referenceByCharacter.set(asset.seriesCharacterId, {
                imageUrl: asset.imageUrl,
                confidence,
            });
        }
    }

    const normalizedByKey = new Map(
        params.normalizedProfiles.map(profile => [buildNameKey(profile.name), profile])
    );

    let skippedExisting = 0;
    let skippedNoPalette = 0;
    const toCreate = [];

    for (const character of seriesCharacters) {
        const key = buildNameKey(character.name);
        if (existingKeys.has(key)) {
            skippedExisting += 1;
            continue;
        }

        const palette = bestPaletteByCharacter.get(character.id);
        if (!palette) {
            skippedNoPalette += 1;
            continue;
        }

        const normalized = normalizedByKey.get(key);
        const referenceImageUrl = normalized?.referenceImageUrl
            || referenceByCharacter.get(character.id)?.imageUrl
            || null;
        const sources = normalized?.sources ?? null;

        toCreate.push({
            projectId: params.projectId,
            name: character.name,
            description: character.description ?? null,
            aliases: character.aliases ?? [],
            hairColor: palette.hairColor,
            eyeColor: palette.eyeColor,
            skinTone: palette.skinTone,
            outfits: palette.outfits,
            features: character.features ?? null,
            referenceImageUrl,
            sources,
            colorMeta: {
                hairColor: { explicit: true },
                eyeColor: { explicit: true },
                skinTone: { explicit: true },
                outfits: { explicit: true },
            },
        });
    }

    const created = toCreate.length
        ? await prisma.characterProfile.createMany({ data: toCreate, skipDuplicates: true })
        : { count: 0 };

    return {
        projectId: params.projectId,
        created: created.count,
        skippedExisting,
        skippedNoPalette,
        skippedProject: false,
        finishedAt: new Date().toISOString(),
    };
}

function mergeProfiles(
    existing: NormalizedCharacterProfile,
    incoming: NormalizedCharacterProfile
): NormalizedCharacterProfile {
    const description = (incoming.description && incoming.description.length > (existing.description || '').length)
        ? incoming.description
        : existing.description;
    const features = (incoming.features && incoming.features.length > (existing.features || '').length)
        ? incoming.features
        : existing.features;
    const aliases = mergeAliases(existing.aliases, incoming.aliases, existing.name);
    const sources = mergeSources(existing.sources, incoming.sources);
    const referenceImageUrl = existing.referenceImageUrl || incoming.referenceImageUrl || null;

    const hair = selectColorField(existing, incoming, 'hairColor');
    const eyes = selectColorField(existing, incoming, 'eyeColor');
    const skin = selectColorField(existing, incoming, 'skinTone');
    const outfits = selectColorField(existing, incoming, 'outfits');

    return {
        ...existing,
        description,
        features,
        aliases,
        sources,
        referenceImageUrl,
        hairColor: hair.value as string,
        eyeColor: eyes.value as string,
        skinTone: skin.value as string,
        outfits: outfits.value as NormalizedCharacterProfile['outfits'],
        colorMeta: {
            hairColor: { explicit: hair.explicit },
            eyeColor: { explicit: eyes.explicit },
            skinTone: { explicit: skin.explicit },
            outfits: { explicit: outfits.explicit },
        },
    };
}

function normalizeBootstrapProfiles(
    profiles: NormalizedCharacterProfile[]
): NormalizedCharacterProfile[] {
    const output: NormalizedCharacterProfile[] = [];
    const indexByKey = new Map<string, number>();

    for (const profile of profiles) {
        const normalized = normalizeProfileInput(profile);
        if (!normalized) continue;
        const key = buildNameKey(normalized.name);
        if (!key) continue;

        const existingIndex = indexByKey.get(key);
        if (existingIndex === undefined) {
            indexByKey.set(key, output.length);
            output.push(normalized);
            continue;
        }

        output[existingIndex] = mergeProfiles(output[existingIndex], normalized);
    }

    return output.slice(0, BOOTSTRAP_MAX_CHARACTERS);
}

function normalizeSearchError(error: unknown): Error {
    if (error instanceof Error) {
        const match = error.message.match(/\((\d{3})\)/);
        if (match) {
            (error as Error & { status?: number }).status = Number(match[1]);
        }
        return error;
    }

    return new Error(typeof error === 'string' ? error : 'Unknown error');
}

type EmbeddingPhaseMeta = {
    totalCharacters: number;
    charactersWithReferences: number;
    preferredModel: string;
    primaryEmbeddingsCreated: number;
    primaryEmbeddingsExisting: number;
    fallbackEmbeddingsCreated: number;
    fallbackEmbeddingsExisting: number;
    failedEmbeddings: number;
};

async function buildSeriesCharacterEmbeddings(params: {
    seriesId: string;
    seriesCharacterIds: string[];
}): Promise<EmbeddingPhaseMeta> {
    const preferredModel = resolveAppearanceEmbeddingModel();
    const referenceAssets = await prisma.referenceAsset.findMany({
        where: {
            seriesId: params.seriesId,
            seriesCharacterId: { in: params.seriesCharacterIds },
        },
        select: {
            id: true,
            seriesCharacterId: true,
            imageUrl: true,
            confidence: true,
        },
    });

    const assetsByCharacter = new Map<string, { id: string; imageUrl: string; confidence: number }>();
    for (const asset of referenceAssets) {
        const seriesCharacterId = asset.seriesCharacterId;
        if (!seriesCharacterId) continue;
        const confidence = asset.confidence ?? 1;
        const existing = assetsByCharacter.get(seriesCharacterId);
        if (!existing || confidence > existing.confidence) {
            assetsByCharacter.set(seriesCharacterId, {
                id: asset.id,
                imageUrl: asset.imageUrl,
                confidence,
            });
        }
    }

    let primaryEmbeddingsCreated = 0;
    let primaryEmbeddingsExisting = 0;
    let fallbackEmbeddingsCreated = 0;
    let fallbackEmbeddingsExisting = 0;
    let failedEmbeddings = 0;

    for (const [seriesCharacterId, asset] of assetsByCharacter.entries()) {
        const existingPrimary = await prisma.embedding.findFirst({
            where: {
                entityType: 'series-character',
                entityId: seriesCharacterId,
                model: preferredModel,
            },
            select: { id: true },
        });
        const existingFallback = preferredModel === DEFAULT_EMBEDDING_MODEL_V2
            ? await prisma.embedding.findFirst({
                where: {
                    entityType: 'series-character',
                    entityId: seriesCharacterId,
                    model: DEFAULT_EMBEDDING_MODEL_V1,
                },
                select: { id: true },
            })
            : null;

        if (existingPrimary) {
            primaryEmbeddingsExisting += 1;
        }

        if (existingFallback) {
            fallbackEmbeddingsExisting += 1;
        }

        const needsPrimary = !existingPrimary;
        const needsFallback = preferredModel === DEFAULT_EMBEDDING_MODEL_V2 && !existingFallback;

        if (!needsPrimary && !needsFallback) continue;

        try {
            const base64 = await getFileAsBase64(asset.imageUrl);
            if (needsPrimary) {
                await storeEmbedding({
                    model: preferredModel,
                    values: await extractAppearanceEmbedding(base64, preferredModel),
                    entityType: 'series-character',
                    entityId: seriesCharacterId,
                    meta: {
                        seriesId: params.seriesId,
                        referenceAssetId: asset.id,
                        source: 'bootstrap-reference',
                    },
                });
                primaryEmbeddingsCreated += 1;
            }

            if (needsFallback && preferredModel === DEFAULT_EMBEDDING_MODEL_V2) {
                await storeEmbedding({
                    model: DEFAULT_EMBEDDING_MODEL_V1,
                    values: await extractAppearanceEmbedding(base64, DEFAULT_EMBEDDING_MODEL_V1),
                    entityType: 'series-character',
                    entityId: seriesCharacterId,
                    meta: {
                        seriesId: params.seriesId,
                        referenceAssetId: asset.id,
                        source: 'bootstrap-reference',
                        fallback: true,
                    },
                });
                fallbackEmbeddingsCreated += 1;
            }
        } catch (error) {
            failedEmbeddings += 1;
            logger.warn('Failed to create series-character embedding', {
                seriesCharacterId,
                error,
            });
        }
    }

    return {
        totalCharacters: params.seriesCharacterIds.length,
        charactersWithReferences: assetsByCharacter.size,
        preferredModel,
        primaryEmbeddingsCreated,
        primaryEmbeddingsExisting,
        fallbackEmbeddingsCreated,
        fallbackEmbeddingsExisting,
        failedEmbeddings,
    };
}

export async function runSeriesBootstrapJob(jobId: string): Promise<void> {
    const job = await prisma.seriesBootstrapJob.findUnique({
        where: { id: jobId },
        select: { id: true, status: true, seriesId: true, projectId: true, metadata: true },
    });

    if (!job || job.status !== JobStatus.QUEUED) {
        return;
    }

    const baseMetadata = job.metadata && typeof job.metadata === 'object'
        ? job.metadata as Record<string, unknown>
        : {};
    const force = Boolean(baseMetadata.force);

    await prisma.seriesBootstrapJob.update({
        where: { id: jobId },
        data: {
            status: JobStatus.RUNNING,
            startedAt: new Date(),
        },
    });

    let phase1Meta: Record<string, unknown> | null = null;

    try {
        const series = await prisma.series.findUnique({
            where: { id: job.seriesId },
            select: { id: true, name: true },
        });

        if (!series) {
            await prisma.seriesBootstrapJob.update({
                where: { id: jobId },
                data: {
                    status: JobStatus.FAILED,
                    lastError: 'Series not found',
                    completedAt: new Date(),
                    metadata: {
                        ...baseMetadata,
                        phase1: {
                            skipped: true,
                            reason: 'series_missing',
                            finishedAt: new Date().toISOString(),
                        },
                    },
                },
            });
            return;
        }

        const existingCount = await prisma.seriesCharacter.count({ where: { seriesId: series.id } });
        if (existingCount > 0 && !force) {
            logger.info('Bootstrap skipped; series already has characters', { seriesId: series.id, existingCount });
            await prisma.seriesBootstrapJob.update({
                where: { id: jobId },
                data: {
                    status: JobStatus.COMPLETED,
                    completedAt: new Date(),
                    metadata: {
                        ...baseMetadata,
                        phase1: {
                            skipped: true,
                            reason: 'series_has_characters',
                            existingCount,
                            finishedAt: new Date().toISOString(),
                        },
                    },
                },
            });
            return;
        }
        if (existingCount > 0 && force) {
            logger.info('Bootstrap forced with existing characters', { seriesId: series.id, existingCount });
        }

        logger.info('Running bootstrap search', {
            seriesId: series.id,
            query: series.name,
            maxCharacters: BOOTSTRAP_MAX_CHARACTERS,
        });

        const searchResult = await withRetry(
            async () => {
                try {
                    return await searchCharactersOnline(series.name, BOOTSTRAP_MAX_CHARACTERS, {
                        useImageColors: BOOTSTRAP_USE_IMAGE_COLORS,
                        enableFallbacks: true,
                        mediaType: BOOTSTRAP_MEDIA_TYPE,
                    });
                } catch (error) {
                    throw normalizeSearchError(error);
                }
            },
            `bootstrap search ${series.name}`,
            logger
        );

        const normalized = normalizeBootstrapProfiles(searchResult.characters || []);

        if (!normalized.length) {
            await prisma.seriesBootstrapJob.update({
                where: { id: jobId },
                data: {
                    status: JobStatus.FAILED,
                    lastError: 'No characters found',
                    completedAt: new Date(),
                    metadata: {
                        ...baseMetadata,
                        phase1: {
                            query: series.name,
                            sources: searchResult.sources,
                            artStyle: searchResult.artStyle || null,
                            totalFound: searchResult.characters?.length || 0,
                            normalizedCount: 0,
                            finishedAt: new Date().toISOString(),
                        },
                    },
                },
            });
            return;
        }

        const created = await prisma.seriesCharacter.createMany({
            data: normalized.map(profile => ({
                seriesId: series.id,
                name: profile.name,
                description: profile.description || null,
                aliases: profile.aliases,
                features: profile.features || null,
            })),
            skipDuplicates: true,
        });

        logger.info('Bootstrap search completed', {
            seriesId: series.id,
            normalizedCount: normalized.length,
            persistedCount: created.count,
        });

        phase1Meta = {
            query: series.name,
            sources: searchResult.sources,
            artStyle: searchResult.artStyle || null,
            totalFound: searchResult.characters?.length || 0,
            normalizedCount: normalized.length,
            persistedCount: created.count,
            useImageColors: BOOTSTRAP_USE_IMAGE_COLORS,
            characters: normalized.map(profile => ({
                name: profile.name,
                aliases: profile.aliases,
                description: profile.description || null,
                features: profile.features || null,
                referenceImageUrl: profile.referenceImageUrl || null,
                sources: profile.sources,
                hairColor: profile.hairColor,
                eyeColor: profile.eyeColor,
                skinTone: profile.skinTone,
                outfits: profile.outfits,
                colorMeta: profile.colorMeta,
            })),
            finishedAt: new Date().toISOString(),
        };

        const seriesCharacters = await prisma.seriesCharacter.findMany({
            where: { seriesId: series.id },
            select: { id: true, name: true },
        });
        const characterIdByKey = new Map(
            seriesCharacters.map(entry => [buildNameKey(entry.name), entry.id])
        );

        const referenceCandidates = normalized
            .map(profile => {
                if (!profile.referenceImageUrl) return null;
                const key = buildNameKey(profile.name);
                const seriesCharacterId = characterIdByKey.get(key);
                if (!seriesCharacterId) return null;
                return {
                    seriesId: series.id,
                    seriesCharacterId,
                    imageUrl: profile.referenceImageUrl,
                    label: buildReferenceLabel(profile),
                    confidence: BOOTSTRAP_REFERENCE_CONFIDENCE,
                };
            })
            .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

        const existingAssets = await prisma.referenceAsset.findMany({
            where: { seriesId: series.id },
            select: { seriesCharacterId: true, imageUrl: true },
        });
        const existingAssetKeys = new Set(
            existingAssets.map(entry => `${entry.seriesCharacterId || ''}|${entry.imageUrl}`)
        );
        const referenceAssetsToCreate: typeof referenceCandidates = [];
        const pendingAssetKeys = new Set(existingAssetKeys);
        for (const entry of referenceCandidates) {
            const key = `${entry.seriesCharacterId || ''}|${entry.imageUrl}`;
            if (pendingAssetKeys.has(key)) continue;
            pendingAssetKeys.add(key);
            referenceAssetsToCreate.push(entry);
        }

        const createdReferences = referenceAssetsToCreate.length
            ? await prisma.referenceAsset.createMany({ data: referenceAssetsToCreate })
            : { count: 0 };

        const seriesCharacterIds = seriesCharacters.map(entry => entry.id);
        const existingPalettes = await prisma.characterPalette.findMany({
            where: {
                seriesCharacterId: { in: seriesCharacterIds },
                variantId: null,
            },
            select: { seriesCharacterId: true },
        });
        const paletteByCharacter = new Set(existingPalettes.map(entry => entry.seriesCharacterId));

        let imagePaletteCandidates = 0;
        let imagePaletteCreated = 0;
        let imagePaletteSkipped = 0;
        let textPaletteCreated = 0;
        let textPaletteSkipped = 0;
        let paletteFailures = 0;

        if (referenceAssetsToCreate.length || existingAssets.length) {
            const candidates = await inferPaletteCandidatesForSeries(series.id);
            imagePaletteCandidates = candidates.length;
            for (const candidate of candidates) {
                if (paletteByCharacter.has(candidate.seriesCharacterId)) {
                    imagePaletteSkipped++;
                    continue;
                }

                try {
                    await confirmPalette({
                        seriesCharacterId: candidate.seriesCharacterId,
                        variantId: candidate.variantId,
                        hairColor: candidate.hairColor,
                        eyeColor: candidate.eyeColor,
                        skinTone: candidate.skinTone,
                        outfits: candidate.outfits,
                        confidence: candidate.confidence,
                        source: 'bootstrap-reference',
                        meta: {
                            origin: 'reference-asset',
                            referenceAssetId: candidate.referenceAssetId,
                            referenceAssetUrl: candidate.referenceAssetUrl,
                        },
                    });
                    paletteByCharacter.add(candidate.seriesCharacterId);
                    imagePaletteCreated++;
                } catch (error) {
                    paletteFailures++;
                    logger.warn('Failed to create palette from reference asset', error);
                }
            }
        }

        for (const profile of normalized) {
            const key = buildNameKey(profile.name);
            const seriesCharacterId = characterIdByKey.get(key);
            if (!seriesCharacterId) continue;
            if (paletteByCharacter.has(seriesCharacterId)) {
                textPaletteSkipped++;
                continue;
            }

            const explicitCount = countExplicitColors(profile);
            if (explicitCount === 0) {
                textPaletteSkipped++;
                continue;
            }

            const confidence = Math.min(
                TEXT_PALETTE_MAX_CONFIDENCE,
                TEXT_PALETTE_BASE_CONFIDENCE + explicitCount * TEXT_PALETTE_CONFIDENCE_STEP
            );

            try {
                await confirmPalette({
                    seriesCharacterId,
                    hairColor: profile.hairColor,
                    eyeColor: profile.eyeColor,
                    skinTone: profile.skinTone,
                    outfits: profile.outfits,
                    confidence,
                    source: 'bootstrap-text',
                    meta: {
                        origin: 'text',
                        explicit: profile.colorMeta,
                        sources: profile.sources,
                        referenceImageUrl: profile.referenceImageUrl || null,
                    },
                });
                paletteByCharacter.add(seriesCharacterId);
                textPaletteCreated++;
            } catch (error) {
                paletteFailures++;
                logger.warn('Failed to create palette from text colors', error);
            }
        }

        const phase2Meta = {
            referenceCandidates: referenceCandidates.length,
            referenceAssetsCreated: createdReferences.count,
            referenceAssetsSkipped: referenceCandidates.length - createdReferences.count,
            existingReferenceAssets: existingAssets.length,
            imagePaletteCandidates,
            imagePaletteCreated,
            imagePaletteSkipped,
            textPaletteCreated,
            textPaletteSkipped,
            paletteFailures,
            finishedAt: new Date().toISOString(),
        };

        const phase3Meta = await buildSeriesCharacterEmbeddings({
            seriesId: series.id,
            seriesCharacterIds,
        });

        logger.info('Bootstrap embeddings updated', {
            seriesId: series.id,
            preferredModel: phase3Meta.preferredModel,
            primaryEmbeddingsCreated: phase3Meta.primaryEmbeddingsCreated,
            primaryEmbeddingsExisting: phase3Meta.primaryEmbeddingsExisting,
            fallbackEmbeddingsCreated: phase3Meta.fallbackEmbeddingsCreated,
            fallbackEmbeddingsExisting: phase3Meta.fallbackEmbeddingsExisting,
            failedEmbeddings: phase3Meta.failedEmbeddings,
        });

        const phase4Meta = job.projectId
            ? await syncProjectProfilesFromSeries({
                projectId: job.projectId,
                seriesId: series.id,
                normalizedProfiles: normalized,
            })
            : {
                projectId: null,
                created: 0,
                skippedExisting: 0,
                skippedNoPalette: 0,
                skippedProject: true,
                reason: 'no_project_id',
                finishedAt: new Date().toISOString(),
            };

        logger.info('Bootstrap project profile sync completed', {
            projectId: phase4Meta.projectId,
            created: phase4Meta.created,
            skippedExisting: phase4Meta.skippedExisting,
            skippedNoPalette: phase4Meta.skippedNoPalette,
            skippedProject: phase4Meta.skippedProject,
            reason: phase4Meta.reason,
        });

        const phase1Counts = phase1Meta && typeof phase1Meta === 'object'
            ? {
                totalFound: Number((phase1Meta as { totalFound?: number }).totalFound ?? 0),
                normalizedCount: Number((phase1Meta as { normalizedCount?: number }).normalizedCount ?? 0),
                persistedCount: Number((phase1Meta as { persistedCount?: number }).persistedCount ?? 0),
            }
            : null;

        logger.info('Bootstrap job metrics', {
            seriesId: series.id,
            phase1: phase1Counts,
            phase2: {
                referenceAssetsCreated: phase2Meta.referenceAssetsCreated,
                imagePaletteCreated: phase2Meta.imagePaletteCreated,
                textPaletteCreated: phase2Meta.textPaletteCreated,
                paletteFailures: phase2Meta.paletteFailures,
            },
            phase3: {
                charactersWithReferences: phase3Meta.charactersWithReferences,
                primaryEmbeddingsCreated: phase3Meta.primaryEmbeddingsCreated,
                fallbackEmbeddingsCreated: phase3Meta.fallbackEmbeddingsCreated,
                failedEmbeddings: phase3Meta.failedEmbeddings,
            },
            phase4: {
                created: phase4Meta.created,
                skippedExisting: phase4Meta.skippedExisting,
                skippedNoPalette: phase4Meta.skippedNoPalette,
                skippedProject: phase4Meta.skippedProject,
            },
        });

        const embeddingAvailable = phase3Meta.charactersWithReferences === 0
            || (phase3Meta.primaryEmbeddingsCreated + phase3Meta.primaryEmbeddingsExisting) > 0;

        if (!embeddingAvailable) {
            await prisma.seriesBootstrapJob.update({
                where: { id: jobId },
                data: {
                    status: JobStatus.FAILED,
                    lastError: 'No embeddings generated',
                    completedAt: new Date(),
                    metadata: {
                        ...baseMetadata,
                        phase1: phase1Meta ?? {},
                        phase2: phase2Meta,
                        phase3: phase3Meta,
                        phase4: phase4Meta,
                    },
                },
            });
            return;
        }

        await prisma.seriesBootstrapJob.update({
            where: { id: jobId },
            data: {
                status: JobStatus.COMPLETED,
                completedAt: new Date(),
                metadata: {
                    ...baseMetadata,
                    phase1: phase1Meta ?? {},
                    phase2: phase2Meta,
                    phase3: phase3Meta,
                    phase4: phase4Meta,
                },
            },
        });
    } catch (error) {
        logger.error('Bootstrap job failed', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        await prisma.seriesBootstrapJob.update({
            where: { id: jobId },
            data: {
                status: JobStatus.FAILED,
                lastError: errorMessage,
                completedAt: new Date(),
                metadata: {
                    ...baseMetadata,
                    phase1: phase1Meta ?? {
                        error: errorMessage,
                        finishedAt: new Date().toISOString(),
                    },
                    phase2: {
                        error: errorMessage,
                        finishedAt: new Date().toISOString(),
                    },
                    phase3: {
                        error: errorMessage,
                        finishedAt: new Date().toISOString(),
                    },
                    phase4: {
                        error: errorMessage,
                        finishedAt: new Date().toISOString(),
                    },
                },
            },
        });
    }
}
