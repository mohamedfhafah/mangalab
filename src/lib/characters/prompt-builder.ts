import type { CharacterPalette } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { sanitizeInput } from '@/lib/ai/character-detection/support';
import { getSemanticColorName } from '@/lib/ai/character-detection/colors';

type PaletteEntry = {
    id: string;
    name: string;
    variantName?: string | null;
    features?: string | null;
    palette: CharacterPalette;
};

const selectBestPalette = (palettes: CharacterPalette[]): CharacterPalette | null => {
    if (palettes.length === 0) return null;
    const sorted = [...palettes].sort((a, b) => {
        const confidenceDiff = (b.confidence ?? 0) - (a.confidence ?? 0);
        if (confidenceDiff !== 0) return confidenceDiff;
        return b.createdAt.getTime() - a.createdAt.getTime();
    });
    return sorted[0];
};

const formatColor = (value: string): string => {
    const sanitized = sanitizeInput(value);
    if (!sanitized) return 'Unknown';
    return sanitizeInput(getSemanticColorName(sanitized));
};

const formatOutfits = (outfits: unknown): string => {
    if (Array.isArray(outfits) && outfits.length > 0) {
        const primary = outfits[0] as { primary?: string; secondary?: string; name?: string };
        const primaryColor = primary?.primary ? formatColor(primary.primary) : 'Unknown';
        const secondaryColor = primary?.secondary ? formatColor(primary.secondary) : '';
        return secondaryColor ? `${primaryColor} + ${secondaryColor}` : primaryColor;
    }
    return 'Unknown';
};

export function formatPaletteLockedPrompt(entries: PaletteEntry[]): string {
    if (entries.length === 0) return '';

    let prompt = 'GROUNDED CHARACTER PALETTES (LOCKED):\n\n';

    for (const entry of entries) {
        const name = sanitizeInput(entry.name);
        const variant = entry.variantName ? ` (${sanitizeInput(entry.variantName)})` : '';
        const features = entry.features ? sanitizeInput(entry.features) : '';
        const hair = formatColor(entry.palette.hairColor);
        const eyes = formatColor(entry.palette.eyeColor);
        const skin = formatColor(entry.palette.skinTone);
        const outfit = formatOutfits(entry.palette.outfits);

        prompt += `### ${name}${variant}\n`;
        prompt += `- Hair: ${hair} (LOCKED - adjust brightness for lighting only)\n`;
        prompt += `- Eyes: ${eyes} (LOCKED)\n`;
        prompt += `- Skin: ${skin} (LOCKED)\n`;
        prompt += `- Outfit: ${outfit} (LOCKED)\n`;
        if (features) {
            prompt += `- Features: ${features}\n`;
        }
        prompt += '\n';
    }

    prompt += `RULES:\n`;
    prompt += `1. Do NOT change hue for locked colors; only adjust brightness/saturation for lighting.\n`;
    prompt += `2. Keep palettes consistent across panels and pages.\n`;
    prompt += `3. If a character is partially visible, still enforce their palette.\n`;

    return prompt;
}

export async function buildPaletteLockedPromptForPage(pageId: string): Promise<string | null> {
    const appearances = await prisma.characterAppearance.findMany({
        where: {
            panel: { pageId },
            status: 'MATCHED',
            seriesCharacterId: { not: null },
        },
        select: {
            seriesCharacterId: true,
            variantId: true,
        },
    });

    if (appearances.length === 0) return null;

    const uniqueKeys = new Map<string, { seriesCharacterId: string; variantId: string | null }>();
    for (const appearance of appearances) {
        if (!appearance.seriesCharacterId) continue;
        const key = `${appearance.seriesCharacterId}:${appearance.variantId ?? 'base'}`;
        if (!uniqueKeys.has(key)) {
            uniqueKeys.set(key, {
                seriesCharacterId: appearance.seriesCharacterId,
                variantId: appearance.variantId ?? null,
            });
        }
    }

    const characterIds = Array.from(uniqueKeys.values()).map(entry => entry.seriesCharacterId);
    const characters = await prisma.seriesCharacter.findMany({
        where: { id: { in: characterIds } },
        include: {
            palettes: true,
            variants: { include: { palettes: true } },
        },
    });
    const characterMap = new Map(characters.map(character => [character.id, character]));

    const entries: PaletteEntry[] = [];

    for (const entry of uniqueKeys.values()) {
        const character = characterMap.get(entry.seriesCharacterId);
        if (!character) continue;

        const variant = entry.variantId
            ? character.variants.find(item => item.id === entry.variantId)
            : null;

        const palettes = variant?.palettes?.length ? variant.palettes : character.palettes;
        const palette = selectBestPalette(palettes);
        if (!palette) continue;

        entries.push({
            id: `${entry.seriesCharacterId}:${entry.variantId ?? 'base'}`,
            name: character.name,
            variantName: variant?.name ?? null,
            features: character.features ?? null,
            palette,
        });
    }

    if (entries.length === 0) return null;

    return formatPaletteLockedPrompt(entries);
}
