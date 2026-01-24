import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { CharacterInputSchema, normalizeProfileInput } from '@/lib/characters/character-profile';
import { findDuplicateGroups, findDuplicatesForEntry, LibraryEntry } from '@/lib/characters/character-library';

const logger = createLogger('character-library');

export async function GET(req: NextRequest) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const includeDuplicates = req.nextUrl.searchParams.get('includeDuplicates') === 'true';

        const entries = await prisma.characterLibraryEntry.findMany({
            where: { userId: session.user.id },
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
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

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
                userId: session.user.id,
                name: normalized.name,
                description: normalized.description,
                hairColor: normalized.hairColor,
                eyeColor: normalized.eyeColor,
                skinTone: normalized.skinTone,
                outfits: normalized.outfits,
                features: normalized.features,
                referenceImageUrl: normalized.referenceImageUrl,
                sources: normalized.sources,
            },
        });

        const existing = await prisma.characterLibraryEntry.findMany({
            where: { userId: session.user.id, NOT: { id: profile.id } },
        });
        const duplicates = findDuplicatesForEntry(profile as unknown as LibraryEntry, existing as unknown as LibraryEntry[]);

        return NextResponse.json({ profile, duplicates }, { status: 201 });
    } catch (error) {
        logger.error('Character library create error', error);
        return NextResponse.json({ error: 'Failed to create library entry' }, { status: 500 });
    }
}
