import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { uploadFile } from '@/lib/storage';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { getVisionGenAI } from '@/lib/ai/gemini';
import { CharacterInputSchema, normalizeProfileInput } from '@/lib/characters/character-profile';
import { detectMimeType, extractJsonObject, withRetry, withVisionSlot } from '@/lib/ai/character-detection/support';
import { Prisma } from '@prisma/client';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('project-references');
const ExtractedSchema = z.object({
    characters: z.array(CharacterInputSchema).optional(),
});
type NormalizedCharacter = NonNullable<ReturnType<typeof normalizeProfileInput>>;
type ExtractedPayload = { characters: NormalizedCharacter[] };

/**
 * GET /api/projects/[id]/references
 * List all reference images for a project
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
        const isTemp = projectId === 'temp';

        if (isTemp) {
            return NextResponse.json({ references: [] });
        }

        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const references = await prisma.projectReference.findMany({
            where: { projectId },
            orderBy: { createdAt: 'desc' },
        });

        return NextResponse.json({ references });
    } catch (error) {
        logger.error('[REFERENCES_GET_ERROR]', error);
        return NextResponse.json({ error: 'Failed to fetch references' }, { status: 500 });
    }
}

/**
 * POST /api/projects/[id]/references
 * Upload reference images and optionally extract characters
 */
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
        const isTemp = projectId === 'temp';

        if (!isTemp) {
            const projectResult = await requireProject(projectId, userId, { select: { id: true } });
            if ('response' in projectResult) {
                return projectResult.response;
            }
        }

        const formData = await req.formData();
        const files = formData.getAll('files') as File[];
        const extract = formData.get('extract') === 'true';
        const label = formData.get('label') as string || undefined;
        const primaryRaw = formData.get('primary');
        const isPrimary = primaryRaw === 'true' || primaryRaw === '1';
        const confidenceRaw = formData.get('confidence');
        const parsedConfidence = typeof confidenceRaw === 'string' ? Number.parseFloat(confidenceRaw) : NaN;
        const confidence = Number.isFinite(parsedConfidence)
            ? Math.min(Math.max(parsedConfidence, 0), 1)
            : undefined;

        if (files.length === 0) {
            return NextResponse.json({ error: 'No files provided' }, { status: 400 });
        }

        const created = [];
        const extracted: ExtractedPayload[] = [];

        for (const file of files) {
            // Upload to storage
            const buffer = Buffer.from(await file.arrayBuffer());
            const folder = `references/${projectId}`;
            const filename = `${Date.now()}-${file.name}`;
            const imageUrl = isTemp ? undefined : (await uploadFile(buffer, folder, filename, file.type)).url;

            let extractedData: ExtractedPayload | undefined;

            // Optionally extract character data
            if (extract) {
                try {
                    const base64 = buffer.toString('base64');
                    const mimeType = detectMimeType(base64);

                    const prompt = `Analyze this colored anime/manga image and extract character color profiles.

Return ONLY valid JSON (no markdown):
{
  "characters": [
    {
      "name": "Character name or description if unknown",
      "hairColor": "#HEXCODE",
      "eyeColor": "#HEXCODE",
      "skinTone": "#HEXCODE",
      "outfits": [{ "name": "Visible outfit", "primary": "#HEXCODE", "secondary": "#HEXCODE" }],
      "features": "Distinguishing features"
    }
  ]
}

Be precise with hex color codes by analyzing the actual pixel colors.`;

                    const safetyRule = '\nIf a color is not visible or ambiguous, set it to null.';

                    const result = await withVisionSlot(() =>
                        withRetry(
                            () => getVisionGenAI().models.generateContent({
                                model: 'gemini-3-flash-preview',
                                contents: [
                                    { text: `${prompt}${safetyRule}` },
                                    { inlineData: { data: base64, mimeType } },
                                ],
                            }),
                            'Reference extraction',
                            logger
                        )
                    );

                    const text = result.text || '';
                    const jsonStr = extractJsonObject(text);
                    const parsed = ExtractedSchema.safeParse(JSON.parse(jsonStr));

                    if (parsed.success) {
                        const normalizedCharacters = (parsed.data.characters || [])
                            .map(profile => normalizeProfileInput({ ...profile, referenceImageUrl: imageUrl }))
                            .filter((profile): profile is NormalizedCharacter => Boolean(profile));
                        extractedData = { characters: normalizedCharacters };
                        extracted.push(extractedData);
                    } else {
                        logger.warn('[EXTRACT_ERROR] Invalid extraction format', parsed.error.issues);
                    }
                } catch (err) {
                    logger.error('[EXTRACT_ERROR]', err);
                }
            }

            if (!isTemp && imageUrl) {
                const reference = await prisma.projectReference.create({
                    data: {
                        project: { connect: { id: projectId } },
                        imageUrl,
                        label,
                        isPrimary,
                        confidence: confidence ?? null,
                        extractedCharacters: extractedData?.characters?.length
                            ? {
                                createMany: {
                                    data: extractedData.characters.map(character => ({
                                        name: character.name,
                                        description: character.description ?? null,
                                        hairColor: character.hairColor,
                                        eyeColor: character.eyeColor,
                                        skinTone: character.skinTone,
                                        outfits: character.outfits as Prisma.InputJsonValue,
                                        features: character.features ?? null,
                                        referenceImageUrl: character.referenceImageUrl ?? null,
                                        ...(character.sources
                                            ? { sources: character.sources as Prisma.InputJsonValue }
                                            : {}),
                                    })),
                                },
                            }
                            : undefined,
                    },
                });

                created.push(reference);
            }
        }

        return NextResponse.json({
            success: true,
            references: created,
            extracted: extract ? extracted : undefined,
        });
    } catch (error) {
        logger.error('[REFERENCES_POST_ERROR]', error);
        return NextResponse.json({ error: 'Failed to upload references' }, { status: 500 });
    }
}

/**
 * DELETE /api/projects/[id]/references?refId=xxx
 * Delete a reference image
 */
export async function DELETE(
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
        if (projectId === 'temp') {
            return NextResponse.json({ success: true });
        }
        const { searchParams } = new URL(req.url);
        const refId = searchParams.get('refId');

        if (!refId) {
            return NextResponse.json({ error: 'refId required' }, { status: 400 });
        }

        const projectResult = await requireProject(projectId, userId, { select: { id: true } });
        if ('response' in projectResult) {
            return projectResult.response;
        }

        const reference = await prisma.projectReference.findFirst({
            where: {
                id: refId,
                projectId,
            },
        });

        if (!reference) {
            return NextResponse.json({ error: 'Reference not found' }, { status: 404 });
        }

        await prisma.projectReference.delete({ where: { id: refId } });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('[REFERENCES_DELETE_ERROR]', error);
        return NextResponse.json({ error: 'Failed to delete reference' }, { status: 500 });
    }
}
