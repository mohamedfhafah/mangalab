import { z } from 'zod';
import type { CharacterProfile } from '@prisma/client';
import type { SceneContext } from '@/lib/ai/character-detection';

export const CHARACTER_GROUNDING_ENV = 'FEATURE_CHARACTER_GROUNDING';

const SceneContextSchema = z.object({
    lighting: z.enum(['day', 'night', 'sunset', 'dawn', 'indoor', 'artificial']),
    environment: z.enum(['outdoor', 'indoor', 'underwater', 'space', 'abstract']),
    mood: z.enum(['normal', 'flashback', 'dream', 'intense', 'calm']),
});

const GroundingSnapshotSchema = z.object({
    characterIds: z.array(z.string()),
    confidence: z.number().min(0).max(1).optional(),
    sceneContext: SceneContextSchema.optional(),
}).passthrough();

export type GroundingSnapshot = z.infer<typeof GroundingSnapshotSchema>;

export function isCharacterGroundingEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
    return env[CHARACTER_GROUNDING_ENV] === 'true';
}

export function parseGroundingSnapshot(input: unknown): GroundingSnapshot | null {
    if (!input || typeof input !== 'object') return null;
    const parsed = GroundingSnapshotSchema.safeParse(input);
    return parsed.success ? parsed.data : null;
}

export function resolveGroundedProfiles(
    allProfiles: CharacterProfile[],
    snapshot: GroundingSnapshot | null
): { profiles: CharacterProfile[]; confidence: number; sceneContext: SceneContext | null } {
    if (!snapshot) {
        return { profiles: [], confidence: 0, sceneContext: null };
    }

    const profileMap = new Map(allProfiles.map(profile => [profile.id, profile]));
    const profiles = snapshot.characterIds
        .map(id => profileMap.get(id))
        .filter((profile): profile is CharacterProfile => Boolean(profile));

    const confidence = typeof snapshot.confidence === 'number'
        ? snapshot.confidence
        : (profiles.length > 0 ? 1 : 0);

    return {
        profiles,
        confidence,
        sceneContext: snapshot.sceneContext ?? null,
    };
}

export function selectCharacterStrategy(
    enabled: boolean,
    snapshot: GroundingSnapshot | null
): 'grounding' | 'legacy' {
    if (!enabled) return 'legacy';
    if (!snapshot || snapshot.characterIds.length === 0) return 'legacy';
    return 'grounding';
}
