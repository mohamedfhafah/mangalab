import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('character-import');

const ImportSchema = z.object({
    libraryIds: z.array(z.string().min(1)).min(1),
});

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId } = await context.params;
        const project = await prisma.project.findFirst({
            where: { id: projectId, userId: session.user.id },
            select: { id: true },
        });
        if (!project) {
            return NextResponse.json({ error: 'Project not found' }, { status: 404 });
        }

        const body = await req.json();
        const validation = ImportSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const libraryEntries = await prisma.characterLibraryEntry.findMany({
            where: { id: { in: validation.data.libraryIds }, userId: session.user.id },
        });

        if (libraryEntries.length === 0) {
            return NextResponse.json({ error: 'No library entries found' }, { status: 404 });
        }

        const created = [];
        const skipped: string[] = [];

        for (const entry of libraryEntries) {
            const exists = await prisma.characterProfile.findUnique({
                where: { projectId_name: { projectId, name: entry.name } },
            });

            if (exists) {
                skipped.push(entry.name);
                continue;
            }

            const profile = await prisma.characterProfile.create({
                data: {
                    projectId,
                    name: entry.name,
                    description: entry.description,
                    hairColor: entry.hairColor,
                    eyeColor: entry.eyeColor,
                    skinTone: entry.skinTone,
                    outfits: (entry.outfits as object) ?? [],
                    features: entry.features,
                    referenceImageUrl: entry.referenceImageUrl,
                    sources: (entry.sources as object) ?? [],
                },
            });
            created.push(profile);
        }

        return NextResponse.json({ created, skipped });
    } catch (error) {
        logger.error('Import error', error);
        return NextResponse.json({ error: 'Failed to import characters' }, { status: 500 });
    }
}
