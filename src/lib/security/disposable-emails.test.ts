import { describe, it, expect } from 'vitest';
import { isDisposableEmail, validateEmail, getDisposableDomainCount } from './disposable-emails';

describe('Disposable Email Blocker', () => {
    describe('isDisposableEmail', () => {
        it('should block common disposable email domains', () => {
            const disposableEmails = [
                'test@tempmail.com',
                'user@guerrillamail.com',
                'spam@10minutemail.com',
                'fake@mailinator.com',
                'temp@yopmail.com',
                'trash@throwaway.email',
                'junk@maildrop.cc',
            ];

            disposableEmails.forEach(email => {
                expect(isDisposableEmail(email)).toBe(true);
            });
        });

        it('should allow legitimate email domains', () => {
            const legitimateEmails = [
                'user@gmail.com',
                'user@yahoo.com',
                'user@outlook.com',
                'user@hotmail.com',
                'user@icloud.com',
                'user@protonmail.com',
                'user@company.com',
                'user@university.edu',
            ];

            legitimateEmails.forEach(email => {
                expect(isDisposableEmail(email)).toBe(false);
            });
        });

        it('should be case insensitive', () => {
            expect(isDisposableEmail('User@TempMail.COM')).toBe(true);
            expect(isDisposableEmail('USER@GUERRILLAMAIL.COM')).toBe(true);
        });

        it('should handle invalid email format gracefully', () => {
            expect(isDisposableEmail('notanemail')).toBe(false);
            expect(isDisposableEmail('')).toBe(false);
        });
    });

    describe('validateEmail', () => {
        it('should reject invalid email format', () => {
            const result = validateEmail('notanemail');
            expect(result.valid).toBe(false);
            expect(result.error).toContain('Invalid email format');
        });

        it('should reject disposable emails', () => {
            const result = validateEmail('test@tempmail.com');
            expect(result.valid).toBe(false);
            expect(result.error).toContain('Temporary or disposable');
        });

        it('should accept valid, non-disposable emails', () => {
            const result = validateEmail('user@gmail.com');
            expect(result.valid).toBe(true);
            expect(result.error).toBeUndefined();
        });
    });

    describe('getDisposableDomainCount', () => {
        it('should return a positive count of blocked domains', () => {
            const count = getDisposableDomainCount();
            expect(count).toBeGreaterThan(100); // We have 200+ domains
        });
    });
});
