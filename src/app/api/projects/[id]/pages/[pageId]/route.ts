import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { deleteFile } from '@/lib/storage';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('project-page');

export async function DELETE(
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

        // Get page to find file path
        const page = await prisma.page.findFirst({
            where: { id: pageId, projectId },
        });

        if (!page) {
            return NextResponse.json(
                { error: 'Page not found' },
                { status: 404 }
            );
        }

        // Delete page record
        await prisma.page.delete({
            where: { id: pageId },
        });

        await syncProjectProcessingState(projectId);

        const filesToDelete = [page.originalUrl, page.colorizedUrl, page.translatedUrl, page.combinedUrl]
            .filter((url): url is string => Boolean(url));

        for (const fileUrl of filesToDelete) {
            try {
                await deleteFile(fileUrl);
            } catch {
                // Ignore file deletion errors
            }
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Delete page error', error);
        return NextResponse.json(
            { error: 'Failed to delete page' },
            { status: 500 }
        );
    }
}
