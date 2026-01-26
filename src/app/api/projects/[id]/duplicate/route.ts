import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/utils/logger';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('project-duplicate');

// POST /api/projects/[id]/duplicate - Duplicate a project
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await params;

        // Fetch original project with pages
        const projectResult = await requireProject(projectId, userId, { include: { pages: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }
        const { project: original } = projectResult;

        // Create duplicate project
        const duplicate = await prisma.project.create({
            data: {
                name: `${original.name} (copie)`,
                userId,
                status: 'DRAFT',
                colorStyle: original.colorStyle,
                customStylePrompt: original.customStylePrompt,
                targetLang: original.targetLang,
                resolution: original.resolution,
                aiModel: original.aiModel,
                doColorize: original.doColorize,
                doTranslate: original.doTranslate,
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
