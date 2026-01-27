import { z } from 'zod';
import type { CharacterPalette, CharacterVariant } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { DEFAULT_COLOR, DEFAULT_SKIN_TONE, normalizeColorInput, normalizeOutfits } from '@/lib/characters/character-profile';

const VariantSchema = z.object({
    name: z.string().trim().min(1).max(100),
    notes: z.string().trim().max(500).optional().nullable(),
});

const PaletteSchema = z.object({
    label: z.string().trim().max(100).optional().nullable(),
    hairColor: z.string().optional().nullable(),
    eyeColor: z.string().optional().nullable(),
    skinTone: z.string().optional().nullable(),
    outfits: z.unknown().optional(),
    confidence: z.number().min(0).max(1).optional().nullable(),
    source: z.string().trim().max(100).optional().nullable(),
    meta: z.unknown().optional(),
});

export type VariantInput = z.infer<typeof VariantSchema>;
export type PaletteInput = z.infer<typeof PaletteSchema>;

export function normalizePaletteInput(input: PaletteInput): Omit<CharacterPalette, 'id' | 'createdAt' | 'updatedAt'> {
    const parsed = PaletteSchema.parse(input);

    return {
        seriesCharacterId: null,
        variantId: null,
        label: parsed.label ?? null,
        hairColor: normalizeColorInput(parsed.hairColor, DEFAULT_COLOR),
        eyeColor: normalizeColorInput(parsed.eyeColor, DEFAULT_COLOR),
        skinTone: normalizeColorInput(parsed.skinTone, DEFAULT_SKIN_TONE),
        outfits: normalizeOutfits(parsed.outfits),
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
        source: parsed.source ?? null,
        meta: parsed.meta ?? null,
    };
}

export async function createCharacterVariant(
    seriesCharacterId: string,
    input: VariantInput
): Promise<CharacterVariant> {
    const parsed = VariantSchema.parse(input);

    return prisma.characterVariant.create({
        data: {
            seriesCharacterId,
            name: parsed.name,
            notes: parsed.notes ?? null,
        },
    });
}

export async function updateCharacterVariant(
    variantId: string,
    input: Partial<VariantInput>
): Promise<CharacterVariant> {
    const parsed = VariantSchema.partial().parse(input);

    return prisma.characterVariant.update({
        where: { id: variantId },
        data: {
            ...(parsed.name ? { name: parsed.name } : {}),
            ...(parsed.notes !== undefined ? { notes: parsed.notes ?? null } : {}),
        },
    });
}

export async function listCharacterVariants(seriesCharacterId: string): Promise<CharacterVariant[]> {
    return prisma.characterVariant.findMany({
        where: { seriesCharacterId },
        orderBy: { createdAt: 'asc' },
    });
}

export async function saveCharacterPalette(params: {
    seriesCharacterId?: string | null;
    variantId?: string | null;
    palette: PaletteInput;
}): Promise<CharacterPalette> {
    const { seriesCharacterId, variantId, palette } = params;
    if (!seriesCharacterId && !variantId) {
        throw new Error('Palette must belong to a series character or variant.');
    }

    const normalized = normalizePaletteInput(palette);

    return prisma.characterPalette.create({
        data: {
            ...normalized,
            seriesCharacterId: seriesCharacterId ?? null,
            variantId: variantId ?? null,
        },
    });
}
