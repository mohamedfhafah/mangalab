import { describe, expect, it } from 'vitest';
import type { CharacterProfile } from '@prisma/client';
import {
    CHARACTER_GROUNDING_ENV,
    isCharacterGroundingEnabled,
    parseGroundingSnapshot,
    resolveGroundedProfiles,
    selectCharacterStrategy,
} from './grounding';

const makeProfile = (overrides: Partial<CharacterProfile> = {}): CharacterProfile => ({
    id: overrides.id ?? 'char-1',
    projectId: overrides.projectId ?? 'project-1',
    name: overrides.name ?? 'Aki',
    description: overrides.description ?? null,
    aliases: overrides.aliases ?? [],
    hairColor: overrides.hairColor ?? '#000000',
    eyeColor: overrides.eyeColor ?? '#000000',
    skinTone: overrides.skinTone ?? '#000000',
    outfits: overrides.outfits ?? [],
    features: overrides.features ?? null,
    referenceImageUrl: overrides.referenceImageUrl ?? null,
    sources: overrides.sources ?? null,
    colorMeta: overrides.colorMeta ?? null,
    createdAt: overrides.createdAt ?? new Date('2026-01-01T00:00:00Z'),
    updatedAt: overrides.updatedAt ?? new Date('2026-01-01T00:00:00Z'),
});

describe('isCharacterGroundingEnabled', () => {
    it('returns false when env flag is not set', () => {
        expect(isCharacterGroundingEnabled({} as NodeJS.ProcessEnv)).toBe(false);
    });

    it('returns true when env flag is set to true', () => {
        const env = { [CHARACTER_GROUNDING_ENV]: 'true' } as NodeJS.ProcessEnv;
        expect(isCharacterGroundingEnabled(env)).toBe(true);
    });
});

describe('parseGroundingSnapshot', () => {
    it('returns null for invalid input', () => {
        expect(parseGroundingSnapshot('bad')).toBeNull();
    });

    it('parses a valid snapshot', () => {
        const snapshot = parseGroundingSnapshot({
            characterIds: ['char-1'],
            confidence: 0.8,
            sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
        });

        expect(snapshot?.characterIds).toEqual(['char-1']);
        expect(snapshot?.confidence).toBe(0.8);
        expect(snapshot?.sceneContext?.lighting).toBe('day');
    });
});

describe('resolveGroundedProfiles', () => {
    it('returns empty when snapshot is missing', () => {
        const result = resolveGroundedProfiles([], null);
        expect(result.profiles).toEqual([]);
        expect(result.confidence).toBe(0);
    });

    it('maps snapshot ids to profiles in order', () => {
        const profiles = [
            makeProfile({ id: 'char-1', name: 'Aki' }),
            makeProfile({ id: 'char-2', name: 'Mira' }),
        ];
        const snapshot = parseGroundingSnapshot({
            characterIds: ['char-2', 'char-1'],
        });
        const result = resolveGroundedProfiles(profiles, snapshot);

        expect(result.profiles.map(profile => profile.id)).toEqual(['char-2', 'char-1']);
        expect(result.confidence).toBe(1);
    });
});

describe('selectCharacterStrategy', () => {
    it('uses legacy when disabled', () => {
        const snapshot = parseGroundingSnapshot({ characterIds: ['char-1'] });
        expect(selectCharacterStrategy(false, snapshot)).toBe('legacy');
    });

    it('uses legacy when snapshot is empty', () => {
        const snapshot = parseGroundingSnapshot({ characterIds: [] });
        expect(selectCharacterStrategy(true, snapshot)).toBe('legacy');
    });

    it('uses grounding when enabled with ids', () => {
        const snapshot = parseGroundingSnapshot({ characterIds: ['char-1'] });
        expect(selectCharacterStrategy(true, snapshot)).toBe('grounding');
    });
});
