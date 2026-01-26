import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { uploadFile } from '@/lib/storage';
import { createLogger } from '@/lib/utils/logger';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('project');

const MIME_EXTENSION_MAP: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
};

function getFileExtension(file: File): string {
    const fromMime = MIME_EXTENSION_MAP[file.type];
    if (fromMime) return fromMime;
    const match = file.name.match(/\.([a-z0-9]+)$/i);
    return match ? match[1].toLowerCase() : 'png';
}

// Add pages to a project
export async function POST(
    request: NextRequest,
    params: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await params.params;

        const projectResult = await requireProject(projectId, userId);
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const formData = await request.formData();
        const files = formData.getAll('files') as File[];

        if (!files.length) {
            return NextResponse.json(
                { error: 'No files provided' },
                { status: 400 }
            );
        }

        // Get current page count for ordering
        const existingPageCount = await prisma.page.count({
            where: { projectId },
        });

        const uploadedPages = [];

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const pageNumber = existingPageCount + i + 1;
            const extension = getFileExtension(file);
            const filename = `page-${pageNumber.toString().padStart(4, '0')}.${extension}`;

            // Upload via storage lib (handles local/cloud)
            const uploadResult = await uploadFile(file, projectId, filename, file.type);

            // Create page record
            const page = await prisma.page.create({
                data: {
                    projectId,
                    pageNumber,
                    originalUrl: uploadResult.url,
                    status: 'PENDING',
                },
            });

            uploadedPages.push({
                id: page.id,
                pageNumber: page.pageNumber,
                originalUrl: page.originalUrl,
                status: page.status,
            });
        }

        // Update project page count
        await prisma.project.update({
            where: { id: projectId },
            data: { totalPages: existingPageCount + files.length },
        });
        await syncProjectProcessingState(projectId);

        return NextResponse.json({
            success: true,
            pages: uploadedPages,
        });
    } catch (error) {
        logger.error('Add pages error', error);
        return NextResponse.json(
            { error: 'Failed to add pages' },
            { status: 500 }
        );
    }
}

// Get project with pages
export async function GET(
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

        const projectResult = await requireProject(projectId, userId, {
            include: {
                pages: {
                    orderBy: { pageNumber: 'asc' },
                },
                processingJobs: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                    select: {
                        id: true,
                        status: true,
                        totalPages: true,
                        processedPages: true,
                        failedPages: true,
                        metadata: true,
                        lastError: true,
                        lastErrorCode: true,
                        startedAt: true,
                        completedAt: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
            },
        });
        if ('response' in projectResult) {
            return projectResult.response;
        }
        const { project } = projectResult;

        return NextResponse.json({ project });
    } catch (error) {
        logger.error('Get project error', error);
        return NextResponse.json(
            { error: 'Failed to get project' },
            { status: 500 }
        );
    }
}

// Delete project
export async function DELETE(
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

        const projectResult = await requireProject(projectId, userId);
        if ('response' in projectResult) {
            return projectResult.response;
        }

        // Delete all pages first
        await prisma.page.deleteMany({
            where: { projectId },
        });

        // Delete project
        await prisma.project.delete({
            where: { id: projectId },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Delete project error', error);
        return NextResponse.json(
            { error: 'Failed to delete project' },
            { status: 500 }
        );
    }
}
