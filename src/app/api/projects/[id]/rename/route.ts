import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('project-rename');

const RenameSchema = z.object({
    name: z.string().min(1).max(100),
});

// PATCH /api/projects/[id]/rename - Rename a project
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId } = await params;
        const body = await request.json();
        const result = RenameSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid name', details: result.error.issues },
                { status: 400 }
            );
        }

        // Verify project belongs to user
        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                userId: session.user.id,
            },
        });

        if (!project) {
            return NextResponse.json({ error: 'Project not found' }, { status: 404 });
        }

        // Update project name
        const updated = await prisma.project.update({
            where: { id: projectId },
            data: { name: result.data.name },
        });

        return NextResponse.json({
            success: true,
            project: {
                id: updated.id,
                name: updated.name,
            },
        });
    } catch (error) {
        logger.error('Rename project error', error);
        return NextResponse.json(
            { error: 'Failed to rename project' },
            { status: 500 }
        );
    }
}
