// Locales and URL helpers. PT-BR is the default and lives at "/"; English lives at "/en/".

export const LOCALES = ['pt-br', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'pt-br';

/** BCP-47 tags for <html lang> and Intl. */
export const LANGUAGE_TAG: Readonly<Record<Locale, string>> = { 'pt-br': 'pt-BR', en: 'en' };

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/** The `[...locale]` route param: undefined for the default locale. Unknown values are a routing bug. */
export function localeFromParam(param: string | undefined): Locale {
  if (param === undefined) return DEFAULT_LOCALE;
  if (!isLocale(param) || param === DEFAULT_LOCALE) throw new Error(`Unknown locale segment "${param}"`);
  return param;
}

export function localeParam(locale: Locale): string | undefined {
  return locale === DEFAULT_LOCALE ? undefined : locale;
}

/** getStaticPaths helper: one entry per locale. */
export function localeStaticParams(): { locale: string | undefined }[] {
  return LOCALES.map((locale) => ({ locale: localeParam(locale) }));
}

/** "/debrief/" → "/en/debrief/" for English. Paths are site-absolute and end with "/". */
export function localePath(locale: Locale, path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return locale === DEFAULT_LOCALE ? clean : `/${locale}${clean === '/' ? '/' : clean}`;
}

/** The same page in another locale (for the language switcher). */
export function switchLocalePath(pathname: string, to: Locale): string {
  const withoutPrefix = pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  return localePath(to, withoutPrefix);
}
