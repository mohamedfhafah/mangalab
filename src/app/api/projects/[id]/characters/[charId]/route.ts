import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { CharacterInputSchema, normalizeProfileUpdate } from '@/lib/characters/character-profile';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('character-detail');

const UpdateProfileSchema = CharacterInputSchema.partial().extend({
    referenceImageUrl: z.string().url().nullable().optional(),
});

/**
 * GET /api/projects/[id]/characters/[charId]
 * Get a single character profile
 */
export async function GET(
    req: NextRequest,
    context: { params: Promise<{ id: string; charId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, charId } = await context.params;

        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const profile = await prisma.characterProfile.findFirst({
            where: {
                id: charId,
                projectId,
            },
        });

        if (!profile) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        return NextResponse.json({ profile });
    } catch (error) {
        logger.error('Character get error', error);
        return NextResponse.json({ error: 'Failed to fetch character' }, { status: 500 });
    }
}

/**
 * PATCH /api/projects/[id]/characters/[charId]
 * Update a character profile
 */
export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string; charId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, charId } = await context.params;

        // Verify ownership
        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const existing = await prisma.characterProfile.findFirst({
            where: {
                id: charId,
                projectId,
            },
        });

        if (!existing) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        const body = await req.json();
        const validation = UpdateProfileSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const data = validation.data;

        // Check name conflict if changing name
        if (data.name && data.name !== existing.name) {
            const conflict = await prisma.characterProfile.findUnique({
                where: { projectId_name: { projectId, name: data.name } },
            });
            if (conflict) {
                return NextResponse.json(
                    { error: `Character "${data.name}" already exists` },
                    { status: 409 }
                );
            }
        }

        const normalized = normalizeProfileUpdate(
            {
                name: existing.name,
                description: existing.description,
                aliases: existing.aliases,
                hairColor: existing.hairColor,
                eyeColor: existing.eyeColor,
                skinTone: existing.skinTone,
                outfits: existing.outfits as Array<{ name: string; primary: string; secondary?: string }>,
                features: existing.features,
                referenceImageUrl: existing.referenceImageUrl,
                sources: existing.sources as unknown as Array<{ source: string; url?: string | null; note?: string | null }>,
                colorMeta: existing.colorMeta as unknown,
            },
            {
                ...data,
                referenceImageUrl: data.referenceImageUrl ?? undefined,
            }
        );

        const profile = await prisma.characterProfile.update({
            where: { id: charId },
            data: {
                name: normalized.name,
                description: normalized.description,
                aliases: normalized.aliases,
                hairColor: normalized.hairColor,
                eyeColor: normalized.eyeColor,
                skinTone: normalized.skinTone,
                outfits: normalized.outfits,
                features: normalized.features,
                referenceImageUrl: normalized.referenceImageUrl,
                sources: normalized.sources,
                colorMeta: normalized.colorMeta,
            },
        });

        return NextResponse.json({ profile });
    } catch (error) {
        logger.error('Character patch error', error);
        return NextResponse.json({ error: 'Failed to update character' }, { status: 500 });
    }
}

/**
 * DELETE /api/projects/[id]/characters/[charId]
 * Delete a character profile
 */
export async function DELETE(
    req: NextRequest,
    context: { params: Promise<{ id: string; charId: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId, charId } = await context.params;

        // Verify ownership
        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const existing = await prisma.characterProfile.findFirst({
            where: {
                id: charId,
                projectId,
            },
        });

        if (!existing) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        await prisma.characterProfile.delete({
            where: { id: charId },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Character delete error', error);
        return NextResponse.json({ error: 'Failed to delete character' }, { status: 500 });
    }
}
