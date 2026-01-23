import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createLogger } from '@/lib/logger';
import { deleteFile } from '@/lib/storage';

const logger = createLogger('project-page');

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { id: projectId, pageId } = await params;

        // Verify project belongs to user
        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                userId: session.user.id,
            },
        });

        if (!project) {
            return NextResponse.json(
                { error: 'Project not found' },
                { status: 404 }
            );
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

        // Decrement page count
        await prisma.project.update({
            where: { id: projectId },
            data: {
                totalPages: { decrement: 1 },
                processedPages: page.status === 'COMPLETED' ? { decrement: 1 } : undefined
            },
        });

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
