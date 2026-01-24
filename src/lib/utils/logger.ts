export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
};

const DEFAULT_LEVEL: LogLevel = process.env.NODE_ENV === 'production' ? 'info' : 'debug';
const CONFIGURED_LEVEL = (process.env.LOG_LEVEL || process.env.NEXT_PUBLIC_LOG_LEVEL || DEFAULT_LEVEL).toLowerCase();
const MIN_LEVEL = LEVEL_RANK[CONFIGURED_LEVEL as LogLevel] ?? LEVEL_RANK[DEFAULT_LEVEL];

function shouldLog(level: LogLevel): boolean {
    return LEVEL_RANK[level] >= MIN_LEVEL;
}

function log(level: LogLevel, scope: string | undefined, message: string, data: unknown[]): void {
    if (!shouldLog(level)) return;

    const payload: Record<string, unknown> = {
        level,
        message,
        timestamp: new Date().toISOString(),
    };
    if (scope) payload.scope = scope;
    if (data.length > 0) payload.data = data;

    const output = JSON.stringify(payload);

    switch (level) {
        case 'error':
            console.error(output);
            break;
        case 'warn':
            console.warn(output);
            break;
        case 'info':
            console.info(output);
            break;
        default:
            console.debug(output);
            break;
    }
}

export function createLogger(scope?: string) {
    return {
        debug(message: string, ...data: unknown[]) {
            log('debug', scope, message, data);
        },
        info(message: string, ...data: unknown[]) {
            log('info', scope, message, data);
        },
        warn(message: string, ...data: unknown[]) {
            log('warn', scope, message, data);
        },
        error(message: string, ...data: unknown[]) {
            log('error', scope, message, data);
        },
    };
}

export const logger = createLogger();
