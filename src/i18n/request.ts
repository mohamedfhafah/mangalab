import { getRequestConfig } from 'next-intl/server';
import { cookies } from 'next/headers';

const locales = ['en', 'fr'] as const;
type Locale = (typeof locales)[number];

export default getRequestConfig(async () => {
    // Get locale from cookie
    const cookieStore = await cookies();
    const localeCookie = cookieStore.get('mangalab_locale')?.value as Locale | undefined;
    const locale = localeCookie && locales.includes(localeCookie) ? localeCookie : 'en';

    return {
        locale,
        messages: (await import(`@/i18n/messages/${locale}.json`)).default,
    };
});
