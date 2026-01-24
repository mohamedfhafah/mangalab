export type CreditsParseResult =
    | { ok: true; value: number }
    | { ok: false; error: string };

export const parseCreditsAmount = (raw: unknown): CreditsParseResult => {
    if (raw === null || raw === undefined) {
        return { ok: false, error: 'Credits value is required' };
    }

    const parsed = Number.parseInt(String(raw), 10);
    if (!Number.isFinite(parsed)) {
        return { ok: false, error: 'Credits value must be a number' };
    }

    return { ok: true, value: parsed };
};

export const parsePositiveCreditsAmount = (raw: unknown): CreditsParseResult => {
    const parsed = parseCreditsAmount(raw);
    if (!parsed.ok) {
        return parsed;
    }

    if (parsed.value <= 0) {
        return { ok: false, error: 'Credits value must be positive' };
    }

    return parsed;
};

export const canApplyCreditDelta = (currentCredits: number, delta: number): { ok: boolean; next: number } => {
    const next = currentCredits + delta;
    return { ok: next >= 0, next };
};
