export type ProcessingErrorCode =
    | 'RATE_LIMIT'
    | 'QUOTA'
    | 'INVALID_INPUT'
    | 'AUTH'
    | 'NETWORK'
    | 'UNKNOWN';

export type ProcessingErrorDetails = {
    code: ProcessingErrorCode;
    message: string;
    hint: string;
    retryable: boolean;
};

const PATTERNS: Array<{
    code: ProcessingErrorCode;
    retryable: boolean;
    hint: string;
    matches: RegExp[];
}> = [
        {
            code: 'RATE_LIMIT',
            retryable: true,
            hint: 'Rate limit hit. Wait a minute or reduce concurrency, then retry.',
            matches: [/rate limit/i, /429/i, /too many requests/i],
        },
        {
            code: 'QUOTA',
            retryable: true,
            hint: 'Quota exhausted. Check billing or wait for quota reset, then retry.',
            matches: [/quota/i, /resource_exhausted/i, /insufficient quota/i],
        },
        {
            code: 'INVALID_INPUT',
            retryable: false,
            hint: 'Input looks invalid. Check image format/size and try re-uploading.',
            matches: [/invalid/i, /unsupported/i, /bad request/i, /malformed/i],
        },
        {
            code: 'AUTH',
            retryable: false,
            hint: 'Authentication failed. Verify API key or project permissions.',
            matches: [/unauthorized/i, /forbidden/i, /api key/i, /permission/i, /auth/i],
        },
        {
            code: 'NETWORK',
            retryable: true,
            hint: 'Network issue. Retry the page or lower concurrency.',
            matches: [/timeout/i, /network/i, /connection/i, /unavailable/i, /socket/i, /econn/i],
        },
    ];

export function classifyProcessingError(message: string): ProcessingErrorDetails {
    for (const pattern of PATTERNS) {
        if (pattern.matches.some((regex) => regex.test(message))) {
            return {
                code: pattern.code,
                message,
                hint: pattern.hint,
                retryable: pattern.retryable,
            };
        }
    }

    return {
        code: 'UNKNOWN',
        message,
        hint: 'Unexpected error. Try again or contact support if it persists.',
        retryable: true,
    };
}
