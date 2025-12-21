import { describe, it, expect } from 'vitest';

/**
 * Unit tests for path sanitization in upload route
 * These test the sanitization functions without needing full route setup
 */

// Replicate the functions from upload route for testing
function sanitizePathComponent(input: string): string {
    return input.replace(/[^a-zA-Z0-9_-]/g, '');
}

function isValidProjectId(id: string): boolean {
    return /^[a-z0-9]{20,30}$/i.test(id);
}

describe('Upload Route Security', () => {
    describe('sanitizePathComponent', () => {
        it('should remove path traversal characters', () => {
            expect(sanitizePathComponent('../..')).toBe('');
            expect(sanitizePathComponent('../../etc/passwd')).toBe('etcpasswd');
            expect(sanitizePathComponent('..\\..\\windows')).toBe('windows');
        });

        it('should remove slashes', () => {
            expect(sanitizePathComponent('path/to/file')).toBe('pathtofile');
            expect(sanitizePathComponent('path\\to\\file')).toBe('pathtofile');
        });

        it('should preserve valid CUID characters', () => {
            expect(sanitizePathComponent('cm1abc123def456ghi789jkl')).toBe('cm1abc123def456ghi789jkl');
            expect(sanitizePathComponent('valid-project_id')).toBe('valid-project_id');
        });

        it('should remove special characters', () => {
            expect(sanitizePathComponent('project@#$%^&*()')).toBe('project');
            expect(sanitizePathComponent('test<script>alert(1)</script>')).toBe('testscriptalert1script');
        });
    });

    describe('isValidProjectId', () => {
        it('should accept valid CUID-like strings', () => {
            expect(isValidProjectId('cm1abc123456789012345678')).toBe(true);
            expect(isValidProjectId('abcdefghij1234567890123')).toBe(true);
        });

        it('should reject strings that are too short', () => {
            expect(isValidProjectId('short')).toBe(false);
            expect(isValidProjectId('1234567890')).toBe(false);
        });

        it('should reject strings that are too long', () => {
            expect(isValidProjectId('a'.repeat(40))).toBe(false);
        });

        it('should reject strings with invalid characters', () => {
            expect(isValidProjectId('valid-with-dash-12345678')).toBe(false);
            expect(isValidProjectId('has/slash/12345678901234')).toBe(false);
            expect(isValidProjectId('has..dots.12345678901234')).toBe(false);
        });

        it('should reject path traversal attempts', () => {
            expect(isValidProjectId('../../etc/passwd')).toBe(false);
            expect(isValidProjectId('../../../var/www')).toBe(false);
        });
    });
});

describe('Path Traversal Attack Prevention', () => {
    it('should block directory traversal sequences', () => {
        const maliciousInputs = [
            '../../../etc/passwd',
            '..\\..\\..\\windows\\system32',
            '....//....//etc',
            '%2e%2e%2f%2e%2e%2f',
            '..%252f..%252f',
        ];

        maliciousInputs.forEach(input => {
            const sanitized = sanitizePathComponent(input);
            expect(sanitized).not.toContain('..');
            expect(sanitized).not.toContain('/');
            expect(sanitized).not.toContain('\\');
        });
    });
});
