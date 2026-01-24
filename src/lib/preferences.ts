export type UserPreferences = {
    language: string;
    defaultTranslation: string;
    defaultResolution: string;
    autoColorize: boolean;
    notificationSound: boolean;
    compactView: boolean;
};

export type PreferenceStore = {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
};

export const DEFAULT_PREFERENCES: UserPreferences = {
    language: 'en',
    defaultTranslation: 'EN',
    defaultResolution: 'HD',
    autoColorize: true,
    notificationSound: true,
    compactView: false,
};

const STORAGE_KEYS: Record<keyof UserPreferences, string> = {
    language: 'mangalab_language',
    defaultTranslation: 'mangalab_defaultTranslation',
    defaultResolution: 'mangalab_defaultResolution',
    autoColorize: 'mangalab_autoColorize',
    notificationSound: 'mangalab_notificationSound',
    compactView: 'mangalab_compactView',
};

export function readPreferences(store: PreferenceStore, fallback = DEFAULT_PREFERENCES): UserPreferences {
    return {
        language: store.getItem(STORAGE_KEYS.language) || fallback.language,
        defaultTranslation: store.getItem(STORAGE_KEYS.defaultTranslation) || fallback.defaultTranslation,
        defaultResolution: store.getItem(STORAGE_KEYS.defaultResolution) || fallback.defaultResolution,
        autoColorize: store.getItem(STORAGE_KEYS.autoColorize) !== 'false',
        notificationSound: store.getItem(STORAGE_KEYS.notificationSound) !== 'false',
        compactView: store.getItem(STORAGE_KEYS.compactView) === 'true',
    };
}

export function writePreferences(store: PreferenceStore, prefs: UserPreferences) {
    (Object.keys(STORAGE_KEYS) as (keyof UserPreferences)[]).forEach((key) => {
        store.setItem(STORAGE_KEYS[key], String(prefs[key]));
    });
}

export function getProjectDefaults(prefs: UserPreferences, supportedLanguages: string[]) {
    const languageCandidate = prefs.defaultTranslation.toLowerCase();
    const targetLang = supportedLanguages.includes(languageCandidate) ? languageCandidate : 'en';
    const allowedResolutions = new Set(['HD', 'HD_PLUS', 'FOUR_K']);
    const resolution = allowedResolutions.has(prefs.defaultResolution) ? prefs.defaultResolution : 'HD';
    const aiModel = resolution === 'HD' ? 'FLASH' : 'PRO';

    return {
        colorize: prefs.autoColorize,
        targetLang,
        resolution,
        aiModel,
    };
}
