import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { uploadFileForUser } from '@/lib/storage';
import { createLogger } from '@/lib/utils/logger';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { FILE_LIMITS, PLAN_FEATURES } from '@/config';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';

const logger = createLogger('page-text');
const MAX_REVISIONS = 20;
const ALLOWED_IMAGE_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
]);

const TextLayerSchema = z.object({
    id: z.string().min(1),
    text: z.string().max(4000),
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    fontSize: z.number(),
    lineHeight: z.number(),
    fontFamily: z.string().min(1),
    color: z.string().min(3),
    backgroundColor: z.string().min(3),
    align: z.enum(['left', 'center', 'right']),
});

const LayersSchema = z.array(TextLayerSchema).max(200);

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

        const formData = await request.formData();
        const image = formData.get('image');
        const layersRaw = formData.get('layers');

        if (!(image instanceof File)) {
            return NextResponse.json({ error: 'Missing image payload' }, { status: 400 });
        }

        if (typeof layersRaw !== 'string') {
            return NextResponse.json({ error: 'Missing layer data' }, { status: 400 });
        }

        if (!ALLOWED_IMAGE_TYPES.has(image.type)) {
            return NextResponse.json(
                { error: 'Invalid file type. Allowed: PNG, JPG, WebP' },
                { status: 400 }
            );
        }

        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { plan: true },
        });

        const plan = user?.plan || session.user.plan || 'FREE';
        const maxSize = PLAN_FEATURES[plan as keyof typeof PLAN_FEATURES]?.maxUploadSize || FILE_LIMITS.maxFileSize;
        if (image.size > maxSize) {
            const maxMB = Math.round(maxSize / (1024 * 1024));
            return NextResponse.json(
                { error: `File too large. Maximum size: ${maxMB}MB` },
                { status: 400 }
            );
        }

        let layersJson: unknown;
        try {
            layersJson = JSON.parse(layersRaw);
        } catch {
            return NextResponse.json({ error: 'Invalid layer data' }, { status: 400 });
        }

        const parsedLayers = LayersSchema.safeParse(layersJson);
        if (!parsedLayers.success) {
            return NextResponse.json({ error: 'Invalid layer data' }, { status: 400 });
        }

        const buffer = Buffer.from(await image.arrayBuffer());
        const paddedPage = page.pageNumber.toString().padStart(4, '0');
        const filename = `page-${paddedPage}-text-${Date.now()}.png`;

        const upload = await uploadFileForUser(
            session.user.id,
            buffer,
            projectId,
            filename,
            image.type || 'image/png',
            { plan }
        );

        const revision: Revision = {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            source: 'text',
            settings: {
                textLayers: parsedLayers.data.length,
            },
            combinedUrl: upload.url,
        };

        const baseAnalysisData = isPlainObject(page.analysisData) ? page.analysisData : {};
        const existingRevisions = Array.isArray(baseAnalysisData.revisions) ? baseAnalysisData.revisions : [];
        const nextRevisions = [revision, ...existingRevisions.filter(item => item && typeof item === 'object' && 'id' in item && item.id !== revision.id)].slice(0, MAX_REVISIONS);

        const nextAnalysisData = {
            ...baseAnalysisData,
            textLayers: parsedLayers.data,
            revisions: nextRevisions as unknown,
            currentRevisionId: revision.id,
        } as Prisma.InputJsonValue;

        await prisma.page.update({
            where: { id: pageId },
            data: {
                combinedUrl: upload.url,
                processedAt: new Date(),
                status: 'COMPLETED',
                errorMessage: null,
                analysisData: nextAnalysisData as Prisma.InputJsonValue,
            },
        });
        await syncProjectProcessingState(projectId);

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Text layer save error', error);
        return NextResponse.json({ error: 'Failed to save text layers' }, { status: 500 });
    }
}
