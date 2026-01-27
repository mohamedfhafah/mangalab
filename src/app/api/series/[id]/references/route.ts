import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import { requireSession } from '@/lib/api/guards';
import { uploadFile } from '@/lib/storage';

const logger = createLogger('series-references-api');

/**
 * POST /api/series/[id]/references
 * Upload reference images for a series character or variant.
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

        const { id: seriesId } = await context.params;

        const series = await prisma.series.findFirst({
            where: { id: seriesId, userId },
            select: { id: true },
        });
        if (!series) {
            return NextResponse.json({ error: 'Series not found' }, { status: 404 });
        }

        const formData = await req.formData();
        const files = formData.getAll('files') as File[];
        const label = (formData.get('label') as string | null) ?? undefined;
        const seriesCharacterId = (formData.get('seriesCharacterId') as string | null) ?? null;
        const variantId = (formData.get('variantId') as string | null) ?? null;
        const confidenceRaw = formData.get('confidence');
        const parsedConfidence = typeof confidenceRaw === 'string' ? Number.parseFloat(confidenceRaw) : NaN;
        const confidence = Number.isFinite(parsedConfidence)
            ? Math.min(Math.max(parsedConfidence, 0), 1)
            : null;

        if (files.length === 0) {
            return NextResponse.json({ error: 'No files provided' }, { status: 400 });
        }

        if (seriesCharacterId) {
            const character = await prisma.seriesCharacter.findFirst({
                where: { id: seriesCharacterId, seriesId },
                select: { id: true },
            });
            if (!character) {
                return NextResponse.json({ error: 'Character not found' }, { status: 404 });
            }
        }

        if (variantId) {
            const variant = await prisma.characterVariant.findFirst({
                where: { id: variantId, seriesCharacter: { seriesId } },
                select: { id: true, seriesCharacterId: true },
            });
            if (!variant) {
                return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
            }
            if (seriesCharacterId && variant.seriesCharacterId !== seriesCharacterId) {
                return NextResponse.json({ error: 'Variant does not belong to character' }, { status: 400 });
            }
        }

        const created = [];

        for (const file of files) {
            const buffer = Buffer.from(await file.arrayBuffer());
            const folder = `series/${seriesId}/references`;
            const filename = `${Date.now()}-${file.name}`;
            const imageUrl = (await uploadFile(buffer, folder, filename, file.type)).url;

            const reference = await prisma.referenceAsset.create({
                data: {
                    seriesId,
                    seriesCharacterId,
                    variantId,
                    imageUrl,
                    label,
                    confidence,
                },
            });

            created.push(reference);
        }

        return NextResponse.json({ references: created });
    } catch (error) {
        logger.error('Failed to upload series references', error);
        return NextResponse.json({ error: 'Failed to upload references' }, { status: 500 });
    }
}
