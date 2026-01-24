import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Test suite for retry logic utilities
 * These tests verify the exponential backoff and error classification behavior
 */

// Mock error classifier function (matches logic in gemini.ts)
function classifyError(error: unknown): 'rate_limit' | 'transient' | 'permanent' {
    const errorObj = error as { status?: number; code?: number; statusCode?: number; message?: string } | null;
    const statusCode = errorObj?.status || errorObj?.code || errorObj?.statusCode;
    const message = (errorObj?.message || '').toLowerCase();

    // Rate limit errors
    if (statusCode === 429 || statusCode === 503 ||
        message.includes('resource_exhausted') ||
        message.includes('rate limit') ||
        message.includes('quota exceeded')) {
        return 'rate_limit';
    }

    // Transient errors
    if (statusCode === 500 || statusCode === 502 || statusCode === 504 ||
        message.includes('timeout') ||
        message.includes('connection') ||
        message.includes('network') ||
        message.includes('unavailable') ||
        message.includes('internal error') ||
        message.includes('temporarily')) {
        return 'transient';
    }

    return 'permanent';
}

// Mock jitter function
function addJitter(delay: number): number {
    const jitterFactor = 0.2;
    const jitter = delay * jitterFactor * (Math.random() - 0.5);
    return Math.max(100, delay + jitter);
}

// Simplified retry function for testing
async function withRetry<T>(
    fn: () => Promise<T>,
    options: {
        maxRetries?: number;
        baseDelay?: number;
        maxDelay?: number;
        context?: string;
    } = {}
): Promise<T> {
    const { maxRetries = 3, baseDelay = 100, maxDelay = 1000, context: _context = 'test' } = options;
    let lastError: unknown;
    let consecutiveRateLimits = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error: unknown) {
            lastError = error;
            const errorType = classifyError(error);

            if (errorType === 'permanent') {
                throw error;
            }

            if (attempt >= maxRetries) {
                break;
            }

            // Calculate delay
            let delay: number;
            if (errorType === 'rate_limit') {
                consecutiveRateLimits++;
                delay = Math.min(baseDelay * Math.pow(2, attempt + consecutiveRateLimits), maxDelay);
            } else {
                delay = Math.min(baseDelay * Math.pow(1.5, attempt), maxDelay);
            }

            delay = addJitter(delay);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw lastError;
}

describe('Error Classification', () => {
    it('should classify 429 as rate_limit', () => {
        const error = { status: 429, message: 'Too Many Requests' };
        expect(classifyError(error)).toBe('rate_limit');
    });

    it('should classify 503 as rate_limit', () => {
        const error = { status: 503, message: 'Service Unavailable' };
        expect(classifyError(error)).toBe('rate_limit');
    });

    it('should classify resource_exhausted message as rate_limit', () => {
        const error = { message: 'RESOURCE_EXHAUSTED: quota exceeded' };
        expect(classifyError(error)).toBe('rate_limit');
    });

    it('should classify 500 as transient', () => {
        const error = { status: 500, message: 'Internal Server Error' };
        expect(classifyError(error)).toBe('transient');
    });

    it('should classify timeout as transient', () => {
        const error = { message: 'Request timeout' };
        expect(classifyError(error)).toBe('transient');
    });

    it('should classify network error as transient', () => {
        const error = { message: 'Network connection failed' };
        expect(classifyError(error)).toBe('transient');
    });

    it('should classify 400 as permanent', () => {
        const error = { status: 400, message: 'Bad Request' };
        expect(classifyError(error)).toBe('permanent');
    });

    it('should classify 401 as permanent', () => {
        const error = { status: 401, message: 'Unauthorized' };
        expect(classifyError(error)).toBe('permanent');
    });

    it('should classify unknown errors as permanent', () => {
        const error = { message: 'Unknown error occurred' };
        expect(classifyError(error)).toBe('permanent');
    });
});

describe('Retry Logic', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('should succeed on first attempt without retry', async () => {
        const mockFn = vi.fn().mockResolvedValue('success');

        const resultPromise = withRetry(mockFn, { maxRetries: 3 });

        const result = await resultPromise;
        expect(result).toBe('success');
        expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should retry on transient error and succeed', async () => {
        const mockFn = vi.fn()
            .mockRejectedValueOnce({ status: 500, message: 'Internal error' })
            .mockResolvedValueOnce('success');

        const resultPromise = withRetry(mockFn, { maxRetries: 3, baseDelay: 10 });

        // Advance timers to allow retry
        await vi.runAllTimersAsync();

        const result = await resultPromise;
        expect(result).toBe('success');
        expect(mockFn).toHaveBeenCalledTimes(2);
    });

    it('should throw immediately on permanent error without retry', async () => {
        const mockFn = vi.fn()
            .mockRejectedValue({ status: 400, message: 'Bad request' });

        await expect(withRetry(mockFn, { maxRetries: 3 }))
            .rejects.toEqual({ status: 400, message: 'Bad request' });

        expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should exhaust retries and throw last error', async () => {
        // Use real timers for this test to avoid unhandled rejection with fake timers
        vi.useRealTimers();

        const mockFn = vi.fn()
            .mockRejectedValue({ status: 500, message: 'Internal error' });

        // Use minimal delays for fast test execution
        await expect(withRetry(mockFn, { maxRetries: 2, baseDelay: 1, maxDelay: 5 }))
            .rejects.toEqual({ status: 500, message: 'Internal error' });

        expect(mockFn).toHaveBeenCalledTimes(3); // Initial + 2 retries

        // Restore fake timers for other tests
        vi.useFakeTimers();
    });
});

describe('Jitter Function', () => {
    it('should return a value close to the input', () => {
        const baseDelay = 1000;
        const results = Array.from({ length: 100 }, () => addJitter(baseDelay));

        // All results should be within ±20% of base (plus minimum of 100)
        results.forEach(result => {
            expect(result).toBeGreaterThanOrEqual(100);
            expect(result).toBeLessThanOrEqual(baseDelay * 1.1 + 100);
        });
    });

    it('should enforce minimum delay of 100ms', () => {
        const result = addJitter(10);
        expect(result).toBeGreaterThanOrEqual(100);
    });
});
