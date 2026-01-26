import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { CharacterInputSchema, normalizeProfileUpdate } from '@/lib/characters/character-profile';
import { z } from 'zod';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('character-library-detail');
const UpdateSchema = CharacterInputSchema.partial().extend({
    referenceImageUrl: z.string().url().nullable().optional(),
});

export async function GET(
    _req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id } = await context.params;
        const profile = await prisma.characterLibraryEntry.findFirst({
            where: { id, userId },
        });

        if (!profile) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        return NextResponse.json({ profile });
    } catch (error) {
        logger.error('Library fetch error', error);
        return NextResponse.json({ error: 'Failed to fetch character' }, { status: 500 });
    }
}

export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id } = await context.params;
        const existing = await prisma.characterLibraryEntry.findFirst({
            where: { id, userId },
        });

        if (!existing) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        const body = await req.json();
        const validation = UpdateSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const normalized = normalizeProfileUpdate(
            {
                name: existing.name,
                description: existing.description ?? undefined,
                aliases: existing.aliases,
                hairColor: existing.hairColor ?? undefined,
                eyeColor: existing.eyeColor ?? undefined,
                skinTone: existing.skinTone ?? undefined,
                outfits: existing.outfits as Array<{ name: string; primary: string; secondary?: string }>,
                features: existing.features ?? undefined,
                referenceImageUrl: existing.referenceImageUrl ?? undefined,
                sources: existing.sources as unknown as Array<{ source: string; url?: string | null; note?: string | null }>,
                colorMeta: existing.colorMeta as unknown,
            },
            {
                ...validation.data,
                hairColor: validation.data.hairColor ?? undefined,
                eyeColor: validation.data.eyeColor ?? undefined,
                skinTone: validation.data.skinTone ?? undefined,
                referenceImageUrl: validation.data.referenceImageUrl ?? undefined,
            }
        );

        const profile = await prisma.characterLibraryEntry.update({
            where: { id },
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
        logger.error('Library update error', error);
        return NextResponse.json({ error: 'Failed to update character' }, { status: 500 });
    }
}

export async function DELETE(
    _req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id } = await context.params;
        const existing = await prisma.characterLibraryEntry.findFirst({
            where: { id, userId },
        });

        if (!existing) {
            return NextResponse.json({ error: 'Character not found' }, { status: 404 });
        }

        await prisma.characterLibraryEntry.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Library delete error', error);
        return NextResponse.json({ error: 'Failed to delete character' }, { status: 500 });
    }
}
