import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { withRateLimit } from '@/lib/security/rate-limit';
import { searchCharactersOnline } from '@/lib/characters/character-search';

const logger = createLogger('character-from-search');

/**
 * POST /api/projects/[id]/characters/from-search
 * Search for manga/anime characters across public sources
 * Example: { query: "Naruto", maxCharacters: 5 }
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const rateLimitError = await withRateLimit('/api/projects/characters/from-search');
    if (rateLimitError) return rateLimitError;

    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId } = await context.params;

        // For wizard: allow 'temp' projectId before project creation
        // Otherwise verify project ownership
        if (projectId !== 'temp') {
            const project = await prisma.project.findFirst({
                where: { id: projectId, userId: session.user.id },
                select: { id: true },
            });

            if (!project) {
                return NextResponse.json({ error: 'Project not found' }, { status: 404 });
            }
        }

        const { query, maxCharacters = 10, useImageColors = true } = await req.json();

        if (!query || typeof query !== 'string') {
            return NextResponse.json({ error: 'Query required' }, { status: 400 });
        }
        const result = await searchCharactersOnline(query.trim(), Math.min(maxCharacters, 20), {
            useImageColors: Boolean(useImageColors),
        });

        if (!result.characters.length) {
            return NextResponse.json({ error: 'No characters found' }, { status: 404 });
        }

        return NextResponse.json({
            success: true,
            seriesName: result.seriesName,
            artStyle: result.artStyle,
            characters: result.characters,
            sources: result.sources,
        });
    } catch (error) {
        logger.error('From search error', error);
        return NextResponse.json({ error: 'Failed to search' }, { status: 500 });
    }
}
