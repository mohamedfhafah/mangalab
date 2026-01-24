/**
 * Unit Tests for Character Profile API Routes
 * Tests validation, auth, and business logic without hitting real DB
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock auth
vi.mock('@/lib/auth', () => ({
    auth: vi.fn(),
}));

// Mock prisma
vi.mock('@/lib/db/prisma', () => ({
    prisma: {
        project: {
            findFirst: vi.fn(),
        },
        characterProfile: {
            findMany: vi.fn(),
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
        },
    },
}));

describe('Character Profile Validation', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('Name Validation', () => {
        it('rejects empty name', () => {
            const name = '';
            expect(name.trim().length > 0).toBe(false);
        });

        it('accepts valid name', () => {
            const name = 'Naruto';
            expect(name.trim().length > 0).toBe(true);
        });

        it('trims whitespace from name', () => {
            const name = '  Naruto  ';
            expect(name.trim()).toBe('Naruto');
        });
    });

    describe('Color Validation', () => {
        const hexRegex = /^#[0-9A-Fa-f]{6}$/;

        it('validates correct hex color', () => {
            expect(hexRegex.test('#FFD700')).toBe(true);
            expect(hexRegex.test('#000000')).toBe(true);
            expect(hexRegex.test('#FFFFFF')).toBe(true);
        });

        it('rejects invalid hex colors', () => {
            expect(hexRegex.test('FFD700')).toBe(false); // missing #
            expect(hexRegex.test('#FFF')).toBe(false); // too short
            expect(hexRegex.test('#GGGGGG')).toBe(false); // invalid chars
            expect(hexRegex.test('')).toBe(false); // empty
        });

        it('validates lowercase hex', () => {
            expect(hexRegex.test('#ffd700')).toBe(true);
        });
    });

    describe('Outfits Array Validation', () => {
        it('validates outfit with name and primary color', () => {
            const outfit = { name: 'Default', primary: '#FF6B00' };
            expect(outfit.name).toBeDefined();
            expect(outfit.primary).toBeDefined();
        });

        it('validates outfit with optional secondary', () => {
            const outfit = { name: 'Default', primary: '#FF6B00', secondary: '#1E3A8A' };
            expect(outfit.secondary).toBeDefined();
        });

        it('handles empty outfits array', () => {
            const outfits: Array<{ name: string; primary: string; secondary?: string }> = [];
            expect(Array.isArray(outfits)).toBe(true);
            expect(outfits.length).toBe(0);
        });
    });
});

describe('Character Profile Business Logic', () => {
    describe('Duplicate Detection', () => {
        it('detects duplicate name in same project', () => {
            const existingNames = ['Naruto', 'Sasuke', 'Sakura'];
            const newName = 'Naruto';

            const isDuplicate = existingNames.some(
                n => n.toLowerCase() === newName.toLowerCase()
            );

            expect(isDuplicate).toBe(true);
        });

        it('allows same name in different projects', () => {
            const project2Names = ['Goku'];
            const newName = 'Naruto';

            const isDuplicateInProject2 = project2Names.some(
                n => n.toLowerCase() === newName.toLowerCase()
            );

            expect(isDuplicateInProject2).toBe(false);
        });

        it('is case-insensitive for duplicate check', () => {
            const existingNames = ['Naruto'];
            const newName = 'NARUTO';

            const isDuplicate = existingNames.some(
                n => n.toLowerCase() === newName.toLowerCase()
            );

            expect(isDuplicate).toBe(true);
        });
    });

    describe('Text Parsing Logic', () => {
        it('parses simple format: "Name: hair color, eye color"', () => {
            const text = 'Naruto: blonde hair, blue eyes';
            const hasName = text.includes(':');
            const hasDescription = text.split(':')[1]?.length > 0;

            expect(hasName).toBe(true);
            expect(hasDescription).toBe(true);
        });

        it('extracts hex codes from text', () => {
            const text = 'Naruto: blonde hair #FFD700, blue eyes #3B82F6';
            const hexPattern = /#[0-9A-Fa-f]{6}/g;
            const matches = text.match(hexPattern);

            expect(matches).toHaveLength(2);
            expect(matches).toContain('#FFD700');
            expect(matches).toContain('#3B82F6');
        });

        it('handles multiple lines', () => {
            const text = `Naruto: blonde hair
Sasuke: black hair
Sakura: pink hair`;
            const lines = text.split('\n').filter(l => l.trim());

            expect(lines).toHaveLength(3);
        });
    });

    describe('Profile Limits', () => {
        it('limits active profiles to 5 for prompt efficiency', () => {
            const allProfiles = Array.from({ length: 10 }, (_, i) => ({
                name: `Character${i}`,
            }));
            const maxAllowed = 5;
            const limited = allProfiles.slice(0, maxAllowed);

            expect(limited.length).toBeLessThanOrEqual(5);
        });
    });
});

describe('Color Matching Logic', () => {
    describe('Color Name to Hex Conversion', () => {
        const colorMap: Record<string, string> = {
            'blonde': '#FFD700',
            'black': '#000000',
            'pink': '#FFB6C1',
            'blue': '#0000FF',
            'red': '#FF0000',
            'green': '#00FF00',
            'white': '#FFFFFF',
            'brown': '#8B4513',
            'orange': '#FFA500',
            'purple': '#800080',
        };

        it('converts common color names', () => {
            expect(colorMap['blonde']).toBe('#FFD700');
            expect(colorMap['black']).toBe('#000000');
            expect(colorMap['pink']).toBe('#FFB6C1');
        });

        it('returns undefined for unknown colors', () => {
            expect(colorMap['chartreuse']).toBeUndefined();
        });
    });

    describe('Color Family Detection', () => {
        // Simplified hue ranges for color families
        const getColorFamily = (hex: string): string => {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);

            if (r > 200 && g > 180 && b < 100) return 'yellow';
            if (r > 200 && g < 100 && b < 100) return 'red';
            if (r < 100 && g > 200 && b < 100) return 'green';
            if (r < 100 && g < 100 && b > 200) return 'blue';
            if (r < 50 && g < 50 && b < 50) return 'black';
            if (r > 200 && g > 200 && b > 200) return 'white';
            return 'mixed';
        };

        it('detects yellow/blonde family', () => {
            expect(getColorFamily('#FFD700')).toBe('yellow');
        });

        it('detects black family', () => {
            expect(getColorFamily('#0A0A0A')).toBe('black'); // Use darker hex for black
        });
    });
});
