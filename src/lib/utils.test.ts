import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    blobToBase64,
    capitalize,
    cn,
    debounce,
    fileToBase64,
    formatDate,
    formatFileSize,
    formatRelativeTime,
    generateId,
    getInitials,
    isClient,
    sleep,
    truncate,
} from './utils';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('utils', () => {
    it('combines class names', () => {
        expect(cn('foo', 'bar')).toBe('foo bar');
    });

    it('formats file sizes', () => {
        expect(formatFileSize(0)).toBe('0 Bytes');
        expect(formatFileSize(1024)).toBe('1 KB');
        expect(formatFileSize(1536)).toBe('1.5 KB');
    });

    it('formats dates and relative time', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2024-01-10T00:00:00Z'));

        const baseDate = new Date('2024-01-02T03:04:05Z');
        const formatted = formatDate(baseDate);
        expect(formatted).toContain('2024');

        expect(formatRelativeTime(new Date('2024-01-10T00:00:30Z'))).toBe('just now');
        expect(formatRelativeTime(new Date('2024-01-09T23:55:00Z'))).toBe('5m ago');
        expect(formatRelativeTime(new Date('2024-01-09T22:00:00Z'))).toBe('2h ago');
        expect(formatRelativeTime(new Date('2024-01-08T00:00:00Z'))).toBe('2d ago');
        expect(formatRelativeTime(new Date('2023-12-31T00:00:00Z'))).toBe(formatDate(new Date('2023-12-31T00:00:00Z')));
    });

    it('waits using sleep', async () => {
        vi.useFakeTimers();
        const promise = sleep(200);
        await vi.advanceTimersByTimeAsync(200);
        await expect(promise).resolves.toBeUndefined();
    });

    it('generates ids and truncates text', () => {
        const id = generateId();
        expect(id).toMatch(/^[0-9a-f-]{36}$/i);

        expect(truncate('short', 10)).toBe('short');
        expect(truncate('this is long', 7)).toBe('this...');
    });

    it('handles base64 conversions', async () => {
        class MockFileReader {
            result: string | null = null;
            onload: null | (() => void) = null;
            onerror: null | ((err: unknown) => void) = null;

            readAsDataURL() {
                const encoded = Buffer.from('data', 'utf8').toString('base64');
                this.result = `data:text/plain;base64,${encoded}`;
                queueMicrotask(() => {
                    if (this.onload) this.onload();
                });
            }
        }

        vi.stubGlobal('FileReader', MockFileReader);

        await expect(fileToBase64({} as File)).resolves.toBe('ZGF0YQ==');
        await expect(blobToBase64({} as Blob)).resolves.toBe('ZGF0YQ==');
    });

    it('detects client environment', () => {
        expect(isClient()).toBe(false);
        vi.stubGlobal('window', {});
        expect(isClient()).toBe(true);
    });

    it('debounces function calls', async () => {
        vi.useFakeTimers();
        const fn = vi.fn();
        const debounced = debounce(fn, 100);

        debounced('a');
        debounced('b');
        expect(fn).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith('b');
    });

    it('capitalizes and extracts initials', () => {
        expect(capitalize('mANGA')).toBe('Manga');
        expect(getInitials('Jane Doe')).toBe('JD');
    });
});
