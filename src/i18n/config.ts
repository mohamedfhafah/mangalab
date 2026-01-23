export const locales = ['en', 'fr'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = {
    en: 'English',
    fr: 'Français',
};

export const localeFlags: Record<Locale, string> = {
    en: '🇬🇧',
    fr: '🇫🇷',
};

// RTL languages (for future support)
export const rtlLocales: string[] = ['ar', 'he'];

export function isRTL(locale: string): boolean {
    return rtlLocales.includes(locale);
}
