'use client';

import { CharacterLibraryManager } from '@/components/character-profile/CharacterLibraryManager';
import { useTranslations } from 'next-intl';

export default function CharacterLibraryPage() {
    const t = useTranslations('characters.library');

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-8">
            <div className="space-y-2 border-b border-border pb-6">
                <h1 className="text-3xl font-bold text-foreground">{t('title')}</h1>
                <p className="text-muted-foreground">{t('subtitle')}</p>
            </div>

            <CharacterLibraryManager />
        </div>
    );
}
