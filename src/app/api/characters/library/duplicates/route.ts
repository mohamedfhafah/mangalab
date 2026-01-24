import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { findDuplicateGroups, LibraryEntry } from '@/lib/characters/character-library';

const logger = createLogger('character-library-duplicates');

export async function GET(_req: NextRequest) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const entries = await prisma.characterLibraryEntry.findMany({
            where: { userId: session.user.id },
            orderBy: { updatedAt: 'desc' },
        });

        let duplicates: ReturnType<typeof findDuplicateGroups> = [];
        try {
            duplicates = findDuplicateGroups(entries as unknown as LibraryEntry[]);
        } catch (error) {
            logger.warn('Duplicate scan failed', error);
        }

        return NextResponse.json({ duplicates });
    } catch (error) {
        logger.error('Duplicate scan error', error);
        return NextResponse.json({ error: 'Failed to detect duplicates' }, { status: 500 });
    }
}
