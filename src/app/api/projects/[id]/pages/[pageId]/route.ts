import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { unlink } from 'fs/promises';
import path from 'path';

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
        const page = await prisma.page.findUnique({
            where: { id: pageId },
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

        // Attempt to delete file if it's local
        try {
            if (page.originalUrl.startsWith('/uploads/')) {
                const filePath = path.join(process.cwd(), 'public', page.originalUrl);
                await unlink(filePath).catch(() => { });
            }
        } catch (e) {
            // Ignore file deletion errors
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Delete page error:', error);
        return NextResponse.json(
            { error: 'Failed to delete page' },
            { status: 500 }
        );
    }
}
