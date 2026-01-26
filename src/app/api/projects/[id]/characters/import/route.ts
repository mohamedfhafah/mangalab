import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('character-import');

const ImportSchema = z.object({
    libraryIds: z.array(z.string().min(1)).min(1),
});

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await context.params;
        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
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
            where: { id: { in: validation.data.libraryIds }, userId },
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
                        aliases: entry.aliases ?? [],
                        hairColor: entry.hairColor,
                        eyeColor: entry.eyeColor,
                        skinTone: entry.skinTone,
                        outfits: (entry.outfits as object) ?? [],
                        features: entry.features,
                        referenceImageUrl: entry.referenceImageUrl,
                        sources: (entry.sources as object) ?? [],
                        colorMeta: entry.colorMeta ?? undefined,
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
