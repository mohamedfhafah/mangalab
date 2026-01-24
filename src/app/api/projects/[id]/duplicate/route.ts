import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';

const logger = createLogger('project-duplicate');

// POST /api/projects/[id]/duplicate - Duplicate a project
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId } = await params;

        // Fetch original project with pages
        const original = await prisma.project.findFirst({
            where: {
                id: projectId,
                userId: session.user.id,
            },
            include: {
                pages: true,
            },
        });

        if (!original) {
            return NextResponse.json({ error: 'Project not found' }, { status: 404 });
        }

        // Create duplicate project
        const duplicate = await prisma.project.create({
            data: {
                name: `${original.name} (copie)`,
                userId: session.user.id,
                status: 'DRAFT',
                colorStyle: original.colorStyle,
                targetLang: original.targetLang,
                resolution: original.resolution,
                totalPages: original.totalPages,
                // Duplicate pages
                pages: {
                    create: original.pages.map(page => ({
                        pageNumber: page.pageNumber,
                        originalUrl: page.originalUrl,
                        colorizedUrl: page.colorizedUrl,
                        translatedUrl: page.translatedUrl,
                        combinedUrl: page.combinedUrl,
                        isBlank: page.isBlank,
                        isManga: page.isManga,
                        analysisData: page.analysisData === null
                            ? Prisma.JsonNull
                            : page.analysisData as Prisma.InputJsonValue,
                        status: page.status,
                    })),
                },
            },
        });

        const snapshot = await syncProjectProcessingState(duplicate.id);

        return NextResponse.json({
            success: true,
            project: {
                id: duplicate.id,
                name: duplicate.name,
                status: snapshot.status,
                pageCount: snapshot.total,
                createdAt: duplicate.createdAt,
            },
        });
    } catch (error) {
        logger.error('Duplicate project error', error);
        return NextResponse.json(
            { error: 'Failed to duplicate project' },
            { status: 500 }
        );
    }
}
