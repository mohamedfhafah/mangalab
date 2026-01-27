import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import type { Embedding } from '@prisma/client';

const logger = createLogger('embedding-store');

export type EmbeddingBackend = 'json' | 'pgvector';

export type EmbeddingInput = {
    model: string;
    values: number[];
    meta?: Record<string, unknown> | null;
    entityType?: string | null;
    entityId?: string | null;
};

export type SimilarEmbedding = {
    id: string;
    score: number;
};

let pgvectorReady: boolean | null = null;

export function getEmbeddingBackend(env: NodeJS.ProcessEnv = process.env): EmbeddingBackend {
    return env.EMBEDDING_BACKEND === 'pgvector' ? 'pgvector' : 'json';
}

export function normalizeEmbeddingValues(values: number[]): number[] {
    if (!Array.isArray(values) || values.length === 0) {
        throw new Error('Embedding values must be a non-empty array.');
    }

    const normalized = values.map((value) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw new Error('Embedding values must be finite numbers.');
        }
        return value;
    });

    return normalized;
}

export async function storeEmbedding(
    input: EmbeddingInput,
    backend: EmbeddingBackend = getEmbeddingBackend()
): Promise<Embedding> {
    const values = normalizeEmbeddingValues(input.values);

    const record = await prisma.embedding.create({
        data: {
            model: input.model,
            dims: values.length,
            values,
            meta: input.meta ?? null,
            entityType: input.entityType ?? null,
            entityId: input.entityId ?? null,
        },
    });

    if (backend === 'pgvector') {
        const ready = await ensurePgvectorReady();
        if (ready) {
            await upsertPgvector(record.id, values);
        }
    }

    return record;
}

export async function findSimilarEmbeddings(
    params: {
        values: number[];
        model?: string;
        limit?: number;
        backend?: EmbeddingBackend;
    }
): Promise<SimilarEmbedding[]> {
    const values = normalizeEmbeddingValues(params.values);
    const limit = Math.max(1, Math.min(params.limit ?? 5, 50));
    const backend = params.backend ?? getEmbeddingBackend();

    if (backend === 'pgvector' && await ensurePgvectorReady()) {
        return queryPgvectorSimilar(values, params.model, limit);
    }

    const candidates = await prisma.embedding.findMany({
        where: params.model ? { model: params.model } : undefined,
        select: { id: true, values: true },
    });

    const scored = candidates.map((candidate) => {
        const vector = Array.isArray(candidate.values)
            ? candidate.values.map((value) => Number(value))
            : [];
        const score = vector.length === values.length ? cosineSimilarity(values, vector) : 0;
        return { id: candidate.id, score };
    });

    return scored
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i += 1) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function ensurePgvectorReady(): Promise<boolean> {
    if (pgvectorReady !== null) return pgvectorReady;
    try {
        await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS vector');
        await prisma.$executeRawUnsafe(
            'CREATE TABLE IF NOT EXISTS embedding_vectors (embedding_id text PRIMARY KEY, vector vector)'
        );
        pgvectorReady = true;
    } catch (error) {
        logger.warn('Pgvector unavailable, falling back to JSON embeddings', error);
        pgvectorReady = false;
    }

    return pgvectorReady;
}

async function upsertPgvector(embeddingId: string, values: number[]): Promise<void> {
    const vectorLiteral = toVectorLiteral(values);
    await prisma.$executeRawUnsafe(
        'INSERT INTO embedding_vectors (embedding_id, vector) VALUES ($1, $2::vector) ON CONFLICT (embedding_id) DO UPDATE SET vector = EXCLUDED.vector',
        embeddingId,
        vectorLiteral
    );
}

async function queryPgvectorSimilar(
    values: number[],
    model: string | undefined,
    limit: number
): Promise<SimilarEmbedding[]> {
    const vectorLiteral = toVectorLiteral(values);
    const rows = model
        ? await prisma.$queryRawUnsafe<{ embedding_id: string; distance: number }[]>(
            'SELECT ev.embedding_id, (ev.vector <-> $1::vector) AS distance FROM embedding_vectors ev JOIN "Embedding" e ON e.id = ev.embedding_id WHERE e.model = $2 ORDER BY ev.vector <-> $1::vector LIMIT $3',
            vectorLiteral,
            model,
            limit
        )
        : await prisma.$queryRawUnsafe<{ embedding_id: string; distance: number }[]>(
            'SELECT ev.embedding_id, (ev.vector <-> $1::vector) AS distance FROM embedding_vectors ev ORDER BY ev.vector <-> $1::vector LIMIT $2',
            vectorLiteral,
            limit
        );

    return rows.map((row) => ({
        id: row.embedding_id,
        score: 1 / (1 + row.distance),
    }));
}

function toVectorLiteral(values: number[]): string {
    return `[${values.map((value) => value.toFixed(6)).join(',')}]`;
}
