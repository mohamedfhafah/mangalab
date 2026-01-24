import { describe, it, expect } from 'vitest';
import { DEFAULT_PREFERENCES, readPreferences, getProjectDefaults } from './preferences';

const createStore = (values: Record<string, string | undefined>) => ({
    getItem: (key: string) => (key in values ? values[key] ?? null : null),
    setItem: () => undefined,
});

describe('preferences', () => {
    it('hydrates defaults when storage is empty', () => {
        const store = createStore({});
        const prefs = readPreferences(store);
        expect(prefs).toEqual(DEFAULT_PREFERENCES);
    });

    it('hydrates stored values', () => {
        const store = createStore({
            mangalab_language: 'fr',
            mangalab_defaultTranslation: 'ES',
            mangalab_defaultResolution: 'FOUR_K',
            mangalab_autoColorize: 'false',
            mangalab_notificationSound: 'false',
            mangalab_compactView: 'true',
        });
        const prefs = readPreferences(store);
        expect(prefs.language).toBe('fr');
        expect(prefs.defaultTranslation).toBe('ES');
        expect(prefs.defaultResolution).toBe('FOUR_K');
        expect(prefs.autoColorize).toBe(false);
        expect(prefs.notificationSound).toBe(false);
        expect(prefs.compactView).toBe(true);
    });

    it('normalizes project defaults from preferences', () => {
        const defaults = getProjectDefaults(
            {
                ...DEFAULT_PREFERENCES,
                defaultTranslation: 'ES',
                defaultResolution: 'FOUR_K',
                autoColorize: false,
            },
            ['en', 'es']
        );
        expect(defaults).toEqual({
            colorize: false,
            targetLang: 'es',
            resolution: 'FOUR_K',
            aiModel: 'PRO',
        });
    });

    it('falls back when preference values are unsupported', () => {
        const defaults = getProjectDefaults(
            {
                ...DEFAULT_PREFERENCES,
                defaultTranslation: 'ZZ',
                defaultResolution: 'SD',
            },
            ['en', 'fr']
        );
        expect(defaults.targetLang).toBe('en');
        expect(defaults.resolution).toBe('HD');
        expect(defaults.aiModel).toBe('FLASH');
    });
});
