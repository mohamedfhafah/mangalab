'use client';

import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

type HelpKey = 'quota' | 'credentials' | 'network';

const HELP_RULES: Array<{ key: HelpKey; pattern: RegExp }> = [
    { key: 'quota', pattern: /rate[_\s-]?limit|quota|resource exhausted|429/i },
    { key: 'credentials', pattern: /api key|credentials|unauthorized|permission|gemini_api_key|missing.*key/i },
    { key: 'network', pattern: /network|fetch|econn|enotfound|timeout/i },
];

function matchHelpKey(error: string): HelpKey | null {
    for (const rule of HELP_RULES) {
        if (rule.pattern.test(error)) return rule.key;
    }
    return null;
}

export function InlineErrorHelp({ error }: { error?: string }) {
    const t = useTranslations('errors.help');
    if (!error) return null;
    const key = matchHelpKey(error);
    if (!key) return null;

    return (
        <div className="mt-2 flex items-start gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 text-muted-foreground" />
            <div>
                <p className="font-medium text-foreground">{t(`${key}.title`)}</p>
                <p>{t(`${key}.description`)}</p>
            </div>
        </div>
    );
}

export default InlineErrorHelp;
