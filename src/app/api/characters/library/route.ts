import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { CharacterInputSchema, normalizeProfileInput } from '@/lib/characters/character-profile';
import { findDuplicateGroups, findDuplicatesForEntry, LibraryEntry } from '@/lib/characters/character-library';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('character-library');

export async function GET(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const includeDuplicates = req.nextUrl.searchParams.get('includeDuplicates') === 'true';

        const entries = await prisma.characterLibraryEntry.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
        });

        if (!includeDuplicates) {
            return NextResponse.json({ profiles: entries });
        }

        let duplicates: ReturnType<typeof findDuplicateGroups> = [];
        try {
            duplicates = findDuplicateGroups(entries as unknown as LibraryEntry[]);
        } catch (error) {
            logger.warn('Duplicate scan failed', error);
        }

        return NextResponse.json({ profiles: entries, duplicates });
    } catch (error) {
        logger.error('Character library fetch error', error);
        return NextResponse.json({ error: 'Failed to fetch library' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const body = await req.json();
        const validation = CharacterInputSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const normalized = normalizeProfileInput(validation.data);
        if (!normalized) {
            return NextResponse.json({ error: 'Invalid character data' }, { status: 400 });
        }

        const profile = await prisma.characterLibraryEntry.create({
            data: {
                userId,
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

        const existing = await prisma.characterLibraryEntry.findMany({
            where: { userId, NOT: { id: profile.id } },
        });
        const duplicates = findDuplicatesForEntry(profile as unknown as LibraryEntry, existing as unknown as LibraryEntry[]);

        return NextResponse.json({ profile, duplicates }, { status: 201 });
    } catch (error) {
        logger.error('Character library create error', error);
        return NextResponse.json({ error: 'Failed to create library entry' }, { status: 500 });
    }
}
