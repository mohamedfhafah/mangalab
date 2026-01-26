/**
 * Unit Tests for Character Detection Library
 * Tests the core functions for detecting characters, building prompts, and validation
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterProfile, Prisma } from '@prisma/client';

const generateContentMock = vi.hoisted(() => vi.fn());
const getGenAIMock = vi.hoisted(() => vi.fn(() => ({
    models: {
        generateContent: generateContentMock,
    },
})));
const getFileAsBase64Mock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/ai/gemini', () => ({
    getGenAI: getGenAIMock,
    getTextGenAI: getGenAIMock,
    getVisionGenAI: getGenAIMock,
}));

vi.mock('@/lib/storage', () => ({
    getFileAsBase64: getFileAsBase64Mock,
}));
import {
    buildCharacterColorReference,
    buildCharacterReferenceData,
    buildLightingInstructions,
    buildReferenceFallbackMap,
    applyReferenceFallbacks,
    buildProfilesSignature,
    detectActiveCharacters,
    detectActiveCharactersFromBase64,
    filterActiveProfiles,
    shouldUseDetection,
    validateColorization,
} from '@/lib/ai/character-detection';

beforeEach(() => {
    vi.clearAllMocks();
});

// Mock profiles for testing
const mockProfiles: CharacterProfile[] = [
    {
        id: 'profile-1',
        projectId: 'project-1',
        name: 'Naruto',
        description: 'Spiky blonde hair',
        aliases: [],
        hairColor: '#FFD700',
        eyeColor: '#3B82F6',
        skinTone: '#FDE68A',
        outfits: [{ name: 'Default', primary: '#FF6B00', secondary: '#1E3A8A' }] as Prisma.JsonValue,
        features: 'Whisker marks on cheeks',
        referenceImageUrl: null,
        sources: null,
        colorMeta: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    },
    {
        id: 'profile-2',
        projectId: 'project-1',
        name: 'Sasuke',
        description: 'Black spiky hair',
        aliases: [],
        hairColor: '#1F2937',
        eyeColor: '#111827',
        skinTone: '#FBBF24',
        outfits: [{ name: 'Default', primary: '#1E3A8A' }] as Prisma.JsonValue,
        features: null,
        referenceImageUrl: null,
        sources: null,
        colorMeta: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    },
    {
        id: 'profile-3',
        projectId: 'project-1',
        name: 'Sakura',
        description: 'Pink hair',
        aliases: [],
        hairColor: '#FFB7C5',
        eyeColor: '#10B981',
        skinTone: '#FDE68A',
        outfits: [{ name: 'Default', primary: '#EF4444' }] as Prisma.JsonValue,
        features: null,
        referenceImageUrl: null,
        sources: null,
        colorMeta: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    },
];

describe('filterActiveProfiles', () => {
    it('returns only profiles matching detected names', () => {
        const detected = ['Naruto', 'Sakura'];
        const result = filterActiveProfiles(mockProfiles, detected);

        expect(result).toHaveLength(2);
        expect(result.map(p => p.name)).toContain('Naruto');
        expect(result.map(p => p.name)).toContain('Sakura');
        expect(result.map(p => p.name)).not.toContain('Sasuke');
    });

    it('handles partial name matches', () => {
        const detected = ['naruto uzumaki']; // Contains "Naruto"
        const result = filterActiveProfiles(mockProfiles, detected);

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Naruto');
    });

    it('matches aliases', () => {
        const profiles: CharacterProfile[] = [
            { ...mockProfiles[0], id: 'profile-12', name: 'Kakashi Hatake', aliases: ['Copy Ninja'] },
        ];
        const detected = ['Copy Ninja'];
        const result = filterActiveProfiles(profiles, detected);

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Kakashi Hatake');
    });

    it('matches word-order swaps', () => {
        const profiles: CharacterProfile[] = [
            { ...mockProfiles[0], id: 'profile-13', name: 'Satoru Gojo', aliases: [] },
        ];
        const detected = ['Gojo Satoru'];
        const result = filterActiveProfiles(profiles, detected);

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Satoru Gojo');
    });

    it('is case insensitive', () => {
        const detected = ['NARUTO', 'SASUKE'];
        const result = filterActiveProfiles(mockProfiles, detected);

        expect(result).toHaveLength(2);
    });

    it('avoids substring false positives', () => {
        const profiles: CharacterProfile[] = [
            { ...mockProfiles[0], id: 'profile-10', name: 'Ann' },
        ];
        const detected = ['Hanna'];
        const result = filterActiveProfiles(profiles, detected);

        expect(result).toHaveLength(0);
    });

    it('matches single token to multi-word profile', () => {
        const profiles: CharacterProfile[] = [
            { ...mockProfiles[0], id: 'profile-11', name: 'Satoru Gojo' },
        ];
        const detected = ['Gojo'];
        const result = filterActiveProfiles(profiles, detected);

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Satoru Gojo');
    });

    it('limits to max 4 profiles', () => {
        const manyProfiles = Array.from({ length: 10 }, (_, i) => ({
            ...mockProfiles[0],
            id: `profile-${i}`,
            name: `Character${i}`,
        }));
        const detected = Array.from({ length: 10 }, (_, i) => `Character${i}`);

        const result = filterActiveProfiles(manyProfiles, detected);

        expect(result).toHaveLength(4);
    });

    it('preserves detection order and ignores unknowns', () => {
        const detected = ['Unknown', 'Sakura', 'Naruto'];
        const result = filterActiveProfiles(mockProfiles, detected);

        expect(result.map(p => p.name)).toEqual(['Sakura', 'Naruto']);
    });

    it('returns empty array when no matches', () => {
        const detected = ['Unknown Character'];
        const result = filterActiveProfiles(mockProfiles, detected);

        expect(result).toHaveLength(0);
    });

    it('returns empty array for empty detection', () => {
        const result = filterActiveProfiles(mockProfiles, []);

        expect(result).toHaveLength(0);
    });
});

describe('buildProfilesSignature', () => {
    it('is stable across ordering', () => {
        const profileA = { ...mockProfiles[0], updatedAt: new Date('2024-01-01T00:00:00.000Z') };
        const profileB = { ...mockProfiles[1], updatedAt: new Date('2024-01-02T00:00:00.000Z') };

        const signature1 = buildProfilesSignature([profileA, profileB]);
        const signature2 = buildProfilesSignature([profileB, profileA]);

        expect(signature1).toBe(signature2);
    });

    it('changes when profile timestamps change', () => {
        const profileA = { ...mockProfiles[0], updatedAt: new Date('2024-01-01T00:00:00.000Z') };
        const profileB = { ...mockProfiles[1], updatedAt: new Date('2024-01-02T00:00:00.000Z') };
        const updatedProfileB = { ...profileB, updatedAt: new Date('2024-01-03T00:00:00.000Z') };

        const signature1 = buildProfilesSignature([profileA, profileB]);
        const signature2 = buildProfilesSignature([profileA, updatedProfileB]);

        expect(signature1).not.toBe(signature2);
    });
});

describe('shouldUseDetection', () => {
    it('requires confidence and characters', () => {
        const lowConfidence = shouldUseDetection({
            characters: ['Naruto'],
            sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
            confidence: 0.1,
        });
        const noCharacters = shouldUseDetection({
            characters: [],
            sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
            confidence: 0.9,
        });
        const valid = shouldUseDetection({
            characters: ['Naruto'],
            sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
            confidence: 0.9,
        });

        expect(lowConfidence).toBe(false);
        expect(noCharacters).toBe(false);
        expect(valid).toBe(true);
    });
});

describe('buildLightingInstructions', () => {
    it('generates night scene instructions', () => {
        const scene = { lighting: 'night' as const, environment: 'outdoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Night scene');
        expect(result).toContain('blue');
        expect(result).toContain('Desaturate');
    });

    it('generates sunset/golden hour instructions', () => {
        const scene = { lighting: 'sunset' as const, environment: 'outdoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('sunset');
        expect(result).toContain('warm');
        expect(result).toContain('orange');
    });

    it('generates dawn instructions', () => {
        const scene = { lighting: 'dawn' as const, environment: 'outdoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('dawn');
        expect(result).toContain('pink');
    });

    it('generates indoor instructions', () => {
        const scene = { lighting: 'indoor' as const, environment: 'indoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Indoor');
        expect(result).toContain('warmer');
    });

    it('generates artificial lighting instructions', () => {
        const scene = { lighting: 'artificial' as const, environment: 'indoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('artificial');
        expect(result).toContain('Vibrant');
    });

    it('defaults to natural daylight', () => {
        const scene = { lighting: 'day' as const, environment: 'outdoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Natural daylight');
    });

    it('adds flashback mood modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'outdoor' as const, mood: 'flashback' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Flashback');
        expect(result).toContain('sepia');
    });

    it('adds dream mood modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'outdoor' as const, mood: 'dream' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Dream');
        expect(result).toContain('ethereal');
    });

    it('adds intense mood modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'outdoor' as const, mood: 'intense' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Intense');
        expect(result).toContain('vivid');
    });

    it('adds calm mood modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'outdoor' as const, mood: 'calm' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('Calm');
        expect(result).toContain('muted');
    });

    // ===== Environment Modifier Tests (lines 388-401) =====

    it('adds underwater environment modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'underwater' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('ENVIRONMENT: Underwater');
        expect(result).toContain('blue-green tint');
        expect(result).toContain('caustic light');
    });

    it('adds space environment modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'space' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('ENVIRONMENT: Space');
        expect(result).toContain('dark background');
        expect(result).toContain('stark highlights');
    });

    it('adds abstract environment modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'abstract' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('ENVIRONMENT: Abstract');
        expect(result).toContain('artistic freedom');
        expect(result).toContain('character color identity');
    });

    it('adds indoor environment modifier', () => {
        const scene = { lighting: 'day' as const, environment: 'indoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).toContain('ENVIRONMENT: Indoor');
        expect(result).toContain('artificial lighting');
        expect(result).toContain('controlled shadows');
    });

    it('does not add modifier for outdoor environment (default)', () => {
        const scene = { lighting: 'day' as const, environment: 'outdoor' as const, mood: 'normal' as const };
        const result = buildLightingInstructions(scene);

        expect(result).not.toContain('ENVIRONMENT:');
    });
});

describe('buildCharacterColorReference', () => {
    it('returns default message for empty profiles', () => {
        const result = buildCharacterColorReference([]);

        expect(result).toContain('No specific character profiles defined');
    });

    it('includes character name in reference', () => {
        const result = buildCharacterColorReference([mockProfiles[0]]);

        expect(result).toContain('Naruto');
    });

    it('includes explicit color properties', () => {
        const result = buildCharacterColorReference([mockProfiles[0]]);

        expect(result).toContain('#FFD700'); // hair
        expect(result).toContain('#3B82F6'); // eyes
    });

    it('includes outfit colors', () => {
        const result = buildCharacterColorReference([mockProfiles[0]]);

        expect(result).toContain('#FF6B00'); // primary
        expect(result).toContain('#1E3A8A'); // secondary
    });

    it('includes features when present', () => {
        const result = buildCharacterColorReference([mockProfiles[0]]);

        expect(result).toContain('Whisker marks');
    });

    it('handles multiple characters', () => {
        const result = buildCharacterColorReference(mockProfiles);

        expect(result).toContain('Naruto');
        expect(result).toContain('Sasuke');
        expect(result).toContain('Sakura');
    });

    it('includes color consistency rules', () => {
        const result = buildCharacterColorReference([mockProfiles[0]]);

        expect(result).toContain('RULES');
        expect(result).toContain('Hair COLOR FAMILY must never change');
    });

    it('marks hair as LOCKED', () => {
        const result = buildCharacterColorReference([mockProfiles[0]]);

        expect(result).toContain('LOCKED');
    });

    it('does not lock unknown colors', () => {
        const unknownHair = { ...mockProfiles[0], hairColor: '#808080', colorMeta: null };
        const result = buildCharacterColorReference([unknownHair]);

        expect(result).toContain('Hair: Unknown');
        expect(result).toContain('infer from context');
    });
});

describe('detectActiveCharacters', () => {
    it('detects characters from a URL', async () => {
        const base64Image = 'iVBORfakebase64';
        getFileAsBase64Mock.mockResolvedValue(base64Image);
        generateContentMock.mockResolvedValue({
            text: JSON.stringify({
                characters: ['Naruto'],
                sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
                confidence: 0.9,
            }),
        });

        const result = await detectActiveCharacters('https://example.com/page.png', mockProfiles);

        expect(getFileAsBase64Mock).toHaveBeenCalledWith('https://example.com/page.png');
        expect(result.characters).toEqual(['Naruto']);
        expect(result.confidence).toBe(0.9);
        const call = generateContentMock.mock.calls[0]?.[0];
        expect(call.model).toBe('gemini-3-flash-preview');
        expect(call.contents[1].inlineData.mimeType).toBe('image/png');
    });

    it('returns defaults when image loading fails', async () => {
        getFileAsBase64Mock.mockRejectedValue(new Error('load failed'));

        const result = await detectActiveCharacters('bad-url', mockProfiles);

        expect(result.characters).toEqual([]);
        expect(result.confidence).toBe(0);
        expect(generateContentMock).not.toHaveBeenCalled();
    });
});

describe('detectActiveCharactersFromBase64', () => {
    it('returns defaults when JSON parsing fails', async () => {
        generateContentMock.mockResolvedValue({ text: 'not json' });

        const result = await detectActiveCharactersFromBase64('iVBORabc', mockProfiles);

        expect(result.characters).toEqual([]);
        expect(result.confidence).toBe(0);
    });

    it('normalizes lighting when confidence is low', async () => {
        generateContentMock.mockResolvedValue({
            text: JSON.stringify({
                characters: ['Sasuke'],
                sceneContext: { lighting: 'sunset', environment: 'outdoor', mood: 'dream' },
                confidence: 0.5,
            }),
        });

        const result = await detectActiveCharactersFromBase64('R0lGODabc', mockProfiles);

        expect(result.sceneContext.lighting).toBe('day');
        expect(result.sceneContext.mood).toBe('normal');
    });

    it('sanitizes profile data in prompts', async () => {
        const dirtyProfile: CharacterProfile = {
            ...mockProfiles[0],
            name: 'Na`ru\nto',
            hairColor: '#FF`D700',
            eyeColor: 'Bl`ue',
        };
        generateContentMock.mockResolvedValue({
            text: JSON.stringify({
                characters: ['Naruto'],
                sceneContext: { lighting: 'day', environment: 'outdoor', mood: 'normal' },
                confidence: 0.8,
            }),
        });

        await detectActiveCharactersFromBase64('UklGRabc', [dirtyProfile]);

        const prompt = generateContentMock.mock.calls[0]?.[0]?.contents?.[0]?.text ?? '';
        expect(prompt).toContain('Naruto');
        expect(prompt).not.toContain('`');
    });
});

describe('buildCharacterReferenceData', () => {
    it('builds reference images for profiles that include URLs', async () => {
        const withRef = { ...mockProfiles[0], referenceImageUrl: 'https://example.com/ref.jpg' };
        const missingRef = { ...mockProfiles[1], referenceImageUrl: 'https://example.com/missing.png' };
        getFileAsBase64Mock
            .mockResolvedValueOnce('/9j/abc')
            .mockRejectedValueOnce(new Error('missing'));

        const result = await buildCharacterReferenceData([withRef, missingRef]);

        expect(getFileAsBase64Mock).toHaveBeenCalledWith(withRef.referenceImageUrl);
        expect(result.referenceImages).toEqual([
            {
                characterName: 'Naruto',
                base64: '/9j/abc',
                mimeType: 'image/jpeg',
            },
        ]);
        expect(result.prompt).toContain('REFERENCE IMAGES PROVIDED BELOW FOR: Naruto');
    });
});

describe('validateColorization', () => {
    it('returns parsed validation results', async () => {
        generateContentMock.mockResolvedValue({
            text: JSON.stringify({
                valid: false,
                issues: ['hair mismatch'],
                confidence: 0.2,
            }),
        });

        const result = await validateColorization(
            'R0lGODabc',
            [mockProfiles[0]],
            { lighting: 'night', environment: 'outdoor', mood: 'normal' }
        );

        expect(result.valid).toBe(false);
        expect(result.issues).toEqual(['hair mismatch']);
        expect(result.confidence).toBe(0.2);
        expect(result.skipped).toBeFalsy();
        const call = generateContentMock.mock.calls[0]?.[0];
        expect(call.contents[1].inlineData.mimeType).toBe('image/gif');
    });

    it('skips validation when no profiles are provided', async () => {
        const result = await validateColorization(
            'iVBORabc',
            [],
            { lighting: 'day', environment: 'outdoor', mood: 'normal' }
        );

        expect(result.valid).toBe(true);
        expect(result.issues).toEqual([]);
        expect(result.confidence).toBe(1);
        expect(result.skipped).toBe(true);
        expect(result.reason).toBe('no-profiles');
        expect(generateContentMock).not.toHaveBeenCalled();
    });

    it('skips validation when the response JSON is invalid', async () => {
        generateContentMock.mockResolvedValue({ text: 'not-json' });

        const result = await validateColorization(
            'iVBORabc',
            [mockProfiles[0]],
            { lighting: 'day', environment: 'outdoor', mood: 'normal' }
        );

        expect(result.valid).toBe(false);
        expect(result.issues).toEqual([]);
        expect(result.skipped).toBe(true);
        expect(result.reason).toBe('parse-error');
    });

    it('skips validation when the response schema is invalid', async () => {
        generateContentMock.mockResolvedValue({
            text: JSON.stringify({
                valid: 'yes',
                issues: 'nope',
                confidence: 2,
            }),
        });

        const result = await validateColorization(
            'iVBORabc',
            [mockProfiles[0]],
            { lighting: 'day', environment: 'outdoor', mood: 'normal' }
        );

        expect(result.valid).toBe(false);
        expect(result.issues).toEqual([]);
        expect(result.skipped).toBe(true);
        expect(result.reason).toBe('schema-error');
    });

    it('skips validation when validation fails', async () => {
        generateContentMock.mockRejectedValue({ status: 400, message: 'bad request' });

        const result = await validateColorization(
            'iVBORabc',
            [mockProfiles[0]],
            { lighting: 'day', environment: 'outdoor', mood: 'normal' }
        );

        expect(result.valid).toBe(false);
        expect(result.issues).toEqual([]);
        expect(result.skipped).toBe(true);
        expect(result.reason).toBe('request-error');
    });
});

describe('buildReferenceFallbackMap', () => {
    it('uses extractedCharacters when available', () => {
        const map = buildReferenceFallbackMap([
            {
                imageUrl: 'https://example.com/ref.png',
                extractedCharacters: [{ name: 'Sakura' }],
            },
        ]);

        expect(map.get('sakura')?.imageUrl).toBe('https://example.com/ref.png');
    });

    it('falls back to extractedData payloads', () => {
        const map = buildReferenceFallbackMap([
            {
                imageUrl: 'https://example.com/ref-2.png',
                extractedData: {
                    characters: [{ name: 'Naruto' }],
                },
            },
        ]);

        expect(map.get('naruto')?.imageUrl).toBe('https://example.com/ref-2.png');
    });

    it('prefers primary references over newer ones', () => {
        const map = buildReferenceFallbackMap([
            {
                imageUrl: 'https://example.com/primary.png',
                createdAt: new Date('2024-01-01T00:00:00.000Z'),
                isPrimary: true,
                extractedCharacters: [{ name: 'Naruto' }],
            },
            {
                imageUrl: 'https://example.com/newer.png',
                createdAt: new Date('2024-02-01T00:00:00.000Z'),
                extractedCharacters: [{ name: 'Naruto' }],
            },
        ]);

        expect(map.get('naruto')?.imageUrl).toBe('https://example.com/primary.png');
    });

    it('is deterministic across input order', () => {
        const references = [
            {
                imageUrl: 'https://example.com/old.png',
                createdAt: new Date('2024-01-01T00:00:00.000Z'),
                confidence: 0.4,
                extractedCharacters: [{ name: 'Sakura' }],
            },
            {
                imageUrl: 'https://example.com/new.png',
                createdAt: new Date('2024-02-01T00:00:00.000Z'),
                confidence: 0.4,
                extractedCharacters: [{ name: 'Sakura' }],
            },
        ];

        const mapA = buildReferenceFallbackMap(references);
        const mapB = buildReferenceFallbackMap([...references].reverse());

        expect(mapA.get('sakura')?.imageUrl).toBe('https://example.com/new.png');
        expect(mapB.get('sakura')?.imageUrl).toBe('https://example.com/new.png');
    });
});

describe('applyReferenceFallbacks', () => {
    it('prefers exact name matches over partial matches', () => {
        const profiles: CharacterProfile[] = [
            { ...mockProfiles[0], id: 'profile-99', name: 'Ann', referenceImageUrl: null },
        ];
        const fallbackMap = new Map([
            ['ann', { imageUrl: 'https://example.com/exact.png', createdAtMs: 1, isPrimary: false, confidence: 0 }],
            ['anna', { imageUrl: 'https://example.com/partial.png', createdAtMs: 2, isPrimary: true, confidence: 1 }],
        ]);

        const result = applyReferenceFallbacks(profiles, fallbackMap);

        expect(result[0].referenceImageUrl).toBe('https://example.com/exact.png');
    });
});
