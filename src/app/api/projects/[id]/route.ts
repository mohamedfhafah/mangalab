import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { uploadFile } from '@/lib/storage';
import { createLogger } from '@/lib/utils/logger';
import { syncProjectProcessingState } from '@/lib/processing/project-processing';

const logger = createLogger('project');

// Add pages to a project
export async function POST(
    request: NextRequest,
    params: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { id: projectId } = await params.params;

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
            const filename = `page-${pageNumber.toString().padStart(4, '0')}.png`;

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
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { id: projectId } = await params;

        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                userId: session.user.id,
            },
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

        if (!project) {
            return NextResponse.json(
                { error: 'Project not found' },
                { status: 404 }
            );
        }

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
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { id: projectId } = await params;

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
