import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';
import { CharacterInputSchema, normalizeProfileInput } from '@/lib/characters/character-profile';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('characters-api');

const CreateProfileSchema = CharacterInputSchema;

/**
 * GET /api/projects/[id]/characters
 * List all character profiles for a project
 */
export async function GET(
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

        // Verify project ownership
        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const profiles = await prisma.characterProfile.findMany({
            where: { projectId },
            orderBy: { createdAt: 'asc' },
        });

        return NextResponse.json({ profiles });
    } catch (error) {
        logger.error('[CHARACTERS_GET_ERROR]', error);
        return NextResponse.json({ error: 'Failed to fetch profiles' }, { status: 500 });
    }
}

/**
 * POST /api/projects/[id]/characters
 * Create a new character profile
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    logger.debug('\n📝 [CHAR_API_POST] === Starting character create ===');

    try {
        const authResult = await requireSession();
        const hasSession = !('response' in authResult);
        logger.debug('📝 [CHAR_API_POST] Auth check:', hasSession);

        if ('response' in authResult) {
            logger.debug('❌ [CHAR_API_POST] Unauthorized - no session');
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await context.params;
        logger.debug('📝 [CHAR_API_POST] Project ID:', projectId);

        // Verify project ownership
        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        logger.debug('📝 [CHAR_API_POST] Project found:', !('response' in projectResult));
        if ('response' in projectResult) {
            logger.debug('❌ [CHAR_API_POST] Project not found');
            return projectResult.response;
        }

        const body = await req.json();
        logger.debug('📝 [CHAR_API_POST] Request body:', JSON.stringify(body, null, 2));

        const validation = CreateProfileSchema.safeParse(body);

        if (!validation.success) {
            logger.debug('❌ [CHAR_API_POST] Validation failed:', validation.error.issues);
            return NextResponse.json(
                { error: validation.error.issues[0].message },
                { status: 400 }
            );
        }

        const data = validation.data;
        const normalized = normalizeProfileInput(data);
        if (!normalized) {
            return NextResponse.json(
                { error: 'Invalid character data' },
                { status: 400 }
            );
        }
        logger.debug('📝 [CHAR_API_POST] Validated data for:', data.name);

        // Check for duplicate name
        logger.debug('📝 [CHAR_API_POST] Checking for duplicate...');
        logger.debug('📝 [CHAR_API_POST] prisma.characterProfile exists:', typeof prisma.characterProfile);

        const existing = await prisma.characterProfile.findUnique({
            where: { projectId_name: { projectId, name: normalized.name } },
        });

        logger.debug('📝 [CHAR_API_POST] Duplicate check result:', existing ? 'EXISTS' : 'NOT FOUND');

        if (existing) {
            logger.debug('⚠️ [CHAR_API_POST] Duplicate character name:', data.name);
            return NextResponse.json(
                { error: `Character "${data.name}" already exists` },
                { status: 409 }
            );
        }

        logger.debug('📝 [CHAR_API_POST] Creating character profile...');
        const profile = await prisma.characterProfile.create({
            data: {
                projectId,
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

        logger.debug('✅ [CHAR_API_POST] SUCCESS! Created profile:', profile.id);
        logger.debug('✅ [CHAR_API_POST]   Name:', profile.name);
        logger.debug('✅ [CHAR_API_POST]   Hair:', profile.hairColor);
        logger.debug('✅ [CHAR_API_POST]   Eyes:', profile.eyeColor);

        return NextResponse.json({ profile }, { status: 201 });
    } catch (error) {
        logger.error('\n❌❌❌ [CHAR_API_POST] EXCEPTION ❌❌❌');
        logger.error('❌ [CHAR_API_POST] Error type:', error?.constructor?.name);
        logger.error('❌ [CHAR_API_POST] Error message:', error instanceof Error ? error.message : String(error));
        logger.error('❌ [CHAR_API_POST] Full error:', error);
        return NextResponse.json({ error: 'Failed to create profile' }, { status: 500 });
    }
}
