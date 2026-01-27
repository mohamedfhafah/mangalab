import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireProject, requireSession } from '@/lib/api/guards';
import { getFileAsBase64 } from '@/lib/storage';
import { buildGroundingCacheKey, queueGroundingPipelineForPage, runGroundingPipelineForPage } from '@/lib/characters/grounding-pipeline';

const GROUNDING_ASYNC_MODE = process.env.GROUNDING_ASYNC_MODE || 'after';
const USE_AFTER = GROUNDING_ASYNC_MODE !== 'inline';

const isPlainObject = (value: unknown): value is Record<string, unknown> => (
    Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, pageId } = await params;
        const projectResult = await requireProject(projectId, userId);
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const page = await prisma.page.findFirst({
            where: { id: pageId, projectId },
            select: { analysisData: true },
        });

        if (!page) {
            return NextResponse.json({ error: 'Page not found' }, { status: 404 });
        }

        const analysisData = isPlainObject(page.analysisData) ? page.analysisData : {};
        return NextResponse.json({ groundingPipeline: analysisData.groundingPipeline ?? null });
    } catch {
        return NextResponse.json({ error: 'Failed to load grounding status' }, { status: 500 });
    }
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, pageId } = await params;
        const projectResult = await requireProject(projectId, userId);
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const page = await prisma.page.findFirst({
            where: { id: pageId, projectId },
            select: { originalUrl: true },
        });

        if (!page) {
            return NextResponse.json({ error: 'Page not found' }, { status: 404 });
        }

        const base64 = await getFileAsBase64(page.originalUrl);
        const cacheKey = buildGroundingCacheKey(base64);
        const retryKey = `${cacheKey}:retry:${Date.now()}`;

        await queueGroundingPipelineForPage(pageId, {
            cacheKey: retryKey,
            sourceUrl: page.originalUrl,
        });

        if (USE_AFTER) {
            after(() => runGroundingPipelineForPage({ pageId, allowCache: false }));
            return NextResponse.json({ status: 'queued' }, { status: 202 });
        }

        await runGroundingPipelineForPage({
            pageId,
            base64Image: base64,
            sourceUrl: page.originalUrl,
            cacheKey: retryKey,
            allowCache: false,
        });

        return NextResponse.json({ status: 'started' }, { status: 200 });
    } catch {
        return NextResponse.json({ error: 'Failed to retry grounding' }, { status: 500 });
    }
}
