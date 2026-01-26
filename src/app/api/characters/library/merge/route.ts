import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { mergeLibraryEntries, LibraryEntry } from '@/lib/characters/character-library';
import { requireSession } from '@/lib/api/guards';

const logger = createLogger('character-library-merge');

const MergeSchema = z.object({
    primaryId: z.string().min(1),
    mergeIds: z.array(z.string().min(1)).min(1),
});

export async function POST(req: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const body = await req.json();
        const validation = MergeSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const { primaryId, mergeIds } = validation.data;
        const uniqueMergeIds = Array.from(new Set(mergeIds)).filter(id => id !== primaryId);

        if (uniqueMergeIds.length === 0) {
            return NextResponse.json({ error: 'No merge candidates provided' }, { status: 400 });
        }

        const entries = await prisma.characterLibraryEntry.findMany({
            where: { id: { in: [primaryId, ...uniqueMergeIds] }, userId },
        });

        const primary = entries.find(entry => entry.id === primaryId);
        if (!primary) {
            return NextResponse.json({ error: 'Primary entry not found' }, { status: 404 });
        }

        const candidates = entries.filter(entry => entry.id !== primaryId);
        if (candidates.length === 0) {
            return NextResponse.json({ error: 'No merge candidates found' }, { status: 404 });
        }

        const merged = mergeLibraryEntries(primary as unknown as LibraryEntry, candidates as unknown as LibraryEntry[]);

        const updated = await prisma.characterLibraryEntry.update({
            where: { id: primaryId },
            data: {
                description: merged.description,
                aliases: merged.aliases ?? undefined,
                hairColor: merged.hairColor,
                eyeColor: merged.eyeColor,
                skinTone: merged.skinTone,
                outfits: merged.outfits,
                features: merged.features,
                referenceImageUrl: merged.referenceImageUrl,
                sources: merged.sources ?? undefined,
                colorMeta: merged.colorMeta ?? undefined,
            },
        });

        await prisma.characterLibraryEntry.deleteMany({
            where: { id: { in: candidates.map(entry => entry.id) }, userId },
        });

        return NextResponse.json({ profile: updated, mergedIds: candidates.map(entry => entry.id) });
    } catch (error) {
        logger.error('Merge error', error);
        return NextResponse.json({ error: 'Failed to merge entries' }, { status: 500 });
    }
}
