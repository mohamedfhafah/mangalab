import { describe, expect, it } from 'vitest';
import { deriveProjectStatus } from './project-processing';

const baseCounts = () => ({
    total: 0,
    completed: 0,
    failed: 0,
    skipped: 0,
    processing: 0,
    analyzing: 0,
});

describe('deriveProjectStatus', () => {
    it('returns PROCESSING while an active job exists', () => {
        const status = deriveProjectStatus(baseCounts(), true);
        expect(status).toBe('PROCESSING');
    });

    it('returns PROCESSING when pages are still processing', () => {
        const counts = { ...baseCounts(), total: 3, processing: 1 };
        const status = deriveProjectStatus(counts, false);
        expect(status).toBe('PROCESSING');
    });

    it('returns DRAFT when there are pending pages', () => {
        const counts = { ...baseCounts(), total: 3, completed: 1 };
        const status = deriveProjectStatus(counts, false);
        expect(status).toBe('DRAFT');
    });

    it('transitions from processing to completed when pages finish', () => {
        const processing = deriveProjectStatus({ ...baseCounts(), total: 2, processing: 2 }, false);
        const completed = deriveProjectStatus({ ...baseCounts(), total: 2, completed: 2 }, false);

        expect(processing).toBe('PROCESSING');
        expect(completed).toBe('COMPLETED');
    });

    it('returns FAILED when all pages failed', () => {
        const status = deriveProjectStatus({ ...baseCounts(), total: 2, failed: 2 }, false);
        expect(status).toBe('FAILED');
    });

    it('returns COMPLETED when pages finished with some failures', () => {
        const status = deriveProjectStatus({ ...baseCounts(), total: 3, completed: 2, failed: 1 }, false);
        expect(status).toBe('COMPLETED');
    });
});
