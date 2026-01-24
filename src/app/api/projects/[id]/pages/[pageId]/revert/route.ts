import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';

const logger = createLogger('page-revert');

const BodySchema = z.object({
    revisionId: z.string().min(1),
});

const MAX_REVISIONS = 20;

type Revision = {
    id: string;
    createdAt?: string;
    source?: string;
    settings?: Record<string, unknown>;
    colorizedUrl?: string | null;
    translatedUrl?: string | null;
    combinedUrl?: string | null;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isRevision(value: unknown): value is Revision {
    if (!isPlainObject(value)) return false;
    return typeof value.id === 'string';
}

function getRevisionImageUrl(revision: Revision): string | null {
    return revision.combinedUrl || revision.colorizedUrl || revision.translatedUrl || null;
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId, pageId } = await params;
        const body = await request.json().catch(() => ({}));
        const parseResult = BodySchema.safeParse(body);

        if (!parseResult.success) {
            return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
        }

        const project = await prisma.project.findFirst({
            where: { id: projectId, userId: session.user.id },
        });

        if (!project) {
            return NextResponse.json({ error: 'Project not found' }, { status: 404 });
        }

        const page = await prisma.page.findFirst({
            where: { id: pageId, projectId },
        });

        if (!page) {
            return NextResponse.json({ error: 'Page not found' }, { status: 404 });
        }

        const analysisData = isPlainObject(page.analysisData) ? page.analysisData : {};
        const rawRevisions = Array.isArray(analysisData.revisions) ? analysisData.revisions : [];
        const revisions = rawRevisions.filter(isRevision) as Revision[];

        const revision = revisions.find(item => item.id === parseResult.data.revisionId);

        if (!revision) {
            return NextResponse.json({ error: 'Revision not found' }, { status: 404 });
        }

        const revisionImageUrl = getRevisionImageUrl(revision);
        if (!revisionImageUrl) {
            return NextResponse.json({ error: 'Revision has no image data' }, { status: 400 });
        }

        const hasCurrentOutput = Boolean(page.combinedUrl || page.colorizedUrl || page.translatedUrl);
        const currentSnapshotExists = revisions.some(item =>
            item.combinedUrl === page.combinedUrl &&
            item.colorizedUrl === page.colorizedUrl &&
            item.translatedUrl === page.translatedUrl
        );

        const currentSnapshot: Revision | null = hasCurrentOutput && !currentSnapshotExists ? {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            source: 'restore',
            colorizedUrl: page.colorizedUrl,
            translatedUrl: page.translatedUrl,
            combinedUrl: page.combinedUrl,
        } : null;

        const withoutSelected = revisions.filter(item => item.id !== revision.id);
        const withSnapshot = currentSnapshot ? [currentSnapshot, ...withoutSelected] : withoutSelected;
        const nextRevisions = [revision, ...withSnapshot.filter(item => item.id !== revision.id)].slice(0, MAX_REVISIONS);

        const nextAnalysisData = {
            ...analysisData,
            revisions: nextRevisions as unknown,
            currentRevisionId: revision.id,
        } as Prisma.InputJsonValue;

        await prisma.page.update({
            where: { id: pageId },
            data: {
                colorizedUrl: revision.colorizedUrl ?? null,
                translatedUrl: revision.translatedUrl ?? null,
                combinedUrl: revision.combinedUrl ?? null,
                processedAt: new Date(),
                status: 'COMPLETED',
                errorMessage: null,
                analysisData: nextAnalysisData,
            },
        });
        await syncProjectProcessingState(projectId);

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Revision restore error', error);
        return NextResponse.json({ error: 'Failed to restore revision' }, { status: 500 });
    }
}
