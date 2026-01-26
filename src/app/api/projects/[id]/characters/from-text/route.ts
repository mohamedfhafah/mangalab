import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { getTextGenAI } from '@/lib/ai/gemini';
import { withRateLimit } from '@/lib/security/rate-limit';
import { CharacterInputSchema, normalizeProfileInput } from '@/lib/characters/character-profile';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('character-from-text');
const CharacterArraySchema = z.array(CharacterInputSchema);

/**
 * POST /api/projects/[id]/characters/from-text
 * Parse text description into character profiles
 * Example: "Naruto: blonde hair #FFD700, blue eyes, orange jacket"
 */
export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const rateLimitError = await withRateLimit('/api/projects/characters/from-text');
    if (rateLimitError) return rateLimitError;

    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id: projectId } = await context.params;
        const isTemp = projectId === 'temp';

        // For wizard: allow 'temp' projectId before project creation
        if (!isTemp) {
            const projectResult = await requireProject(projectId, userId, { select: { id: true } });
            if ('response' in projectResult) {
                return projectResult.response;
            }
        }

        const { description } = await req.json();

        if (!description || typeof description !== 'string') {
            return NextResponse.json({ error: 'Description required' }, { status: 400 });
        }

        // Use Gemini to parse the text
        const prompt = `Parse this character description into structured JSON profiles:

"${description}"

For each character mentioned, extract:
- name: Character name
- description: Brief physical description
- hairColor: Hex color code (e.g., "#FFD700" for blonde). If only color name given, convert to hex. Use null if unknown.
- eyeColor: Hex color code or null if unknown
- skinTone: Hex color code or null if unknown
- outfits: Array of { name: string, primary: string (hex), secondary: string (hex) }
- features: Any distinguishing features

Return ONLY valid JSON array, no markdown:
[{ "name": "...", "hairColor": "#...", ... }]

Rules:
- If a color is not specified or unclear, set it to null.

Color name to hex conversions:
- blonde/yellow: #FFD700
- black: #1A1A1A
- brown: #8B4513
- red: #DC143C
- pink: #FFB6C1
- blue: #3B82F6
- green: #22C55E
- white/silver: #C0C0C0
- orange: #FF6B00
- purple: #9333EA`;

        const result = await getTextGenAI().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt,
        });

        const text = result.text || '';

        // Parse JSON from response
        let profiles;
        try {
            // Remove markdown code blocks if present
            const stripped = text.replace(/```json?\n?|\n?```/g, '').trim();
            const arrayMatch = stripped.match(/\[[\s\S]*\]/);
            const jsonStr = arrayMatch ? arrayMatch[0] : stripped;
            profiles = JSON.parse(jsonStr);
        } catch {
            return NextResponse.json(
                { error: 'Failed to parse AI response', raw: text },
                { status: 500 }
            );
        }

        if (!Array.isArray(profiles)) {
            return NextResponse.json(
                { error: 'Invalid response format' },
                { status: 500 }
            );
        }

        const parsedResult = CharacterArraySchema.safeParse(profiles);
        if (!parsedResult.success) {
            return NextResponse.json(
                { error: 'Invalid response format', details: parsedResult.error.issues },
                { status: 500 }
            );
        }

        const normalizedProfiles = parsedResult.data
            .map(profile => normalizeProfileInput(profile))
            .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));

        // For temp project, just return parsed profiles without saving
        if (isTemp) {
            return NextResponse.json({
                success: true,
                parsed: normalizedProfiles,
            });
        }

        // Validate and save each profile
        const created = [];
        const errors = [];

        for (const p of normalizedProfiles) {
            try {
                // Check for existing
                const existing = await prisma.characterProfile.findUnique({
                    where: { projectId_name: { projectId, name: p.name } },
                });

                if (existing) {
                    errors.push(`${p.name}: already exists`);
                    continue;
                }

                const profile = await prisma.characterProfile.create({
                    data: {
                        projectId,
                        name: p.name,
                        description: p.description || null,
                        aliases: p.aliases,
                        hairColor: p.hairColor,
                        eyeColor: p.eyeColor,
                        skinTone: p.skinTone,
                        outfits: p.outfits,
                        features: p.features || null,
                        sources: p.sources,
                    },
                });
                created.push(profile);
            } catch (err) {
                errors.push(`${p.name}: ${err instanceof Error ? err.message : 'failed'}`);
            }
        }

        return NextResponse.json({
            success: true,
            created,
            errors: errors.length > 0 ? errors : undefined,
            parsed: normalizedProfiles,
        });
    } catch (error) {
        logger.error('From text error', error);
        return NextResponse.json({ error: 'Failed to parse description' }, { status: 500 });
    }
}
