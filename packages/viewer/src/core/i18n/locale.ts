import { canonicalLocale, type AppConfig } from '@ignaciofagian/gisbuilder-config';

/** Last-resort locale, and the language every translation falls back to. */
export const DEFAULT_LOCALE = 'en';

/** Languages written right to left. */
const RTL_LANGUAGES: ReadonlySet<string> = new Set(['ar', 'he', 'fa']);

export type LocaleSource = 'url' | 'config' | 'browser' | 'default';

export interface LocaleCandidates {
  /** `window.location.search`; its `?locale=` parameter wins over everything else. */
  search?: string;
  /** Locale chosen by the app config (see {@link configuredLocale}). */
  configLocale?: string | undefined;
  /** Browser preferences, usually `navigator.languages`. */
  browserLocales?: readonly string[];
  /** Locales users may get. A candidate that matches none of them is skipped. */
  supportedLocales: readonly string[];
}

export interface ResolvedLocale {
  /** Canonical BCP 47 tag, used both for translations and for `Intl` formatting. */
  locale: string;
  source: LocaleSource;
}

/** Primary language subtag of a locale (`es-UY` -> `es`). */
export function languageOf(locale: string): string {
  return (locale.split('-')[0] ?? locale).toLowerCase();
}

/** `rtl` for Arabic, Hebrew and Persian, `ltr` otherwise. */
export function textDirection(locale: string): 'ltr' | 'rtl' {
  return RTL_LANGUAGES.has(languageOf(locale)) ? 'rtl' : 'ltr';
}

/**
 * Matches a requested locale against the supported ones and returns the tag to
 * use, or `undefined` when unsupported. A regional request keeps its region
 * (useful for formatting) when its language is supported: `es-UY` matches `es`.
 * A language request picks the first supported regional variant: `pt` matches `pt-BR`.
 */
export function matchLocale(requested: string, supportedLocales: readonly string[]): string | undefined {
  const locale = canonicalLocale(requested.trim());
  if (!locale) return undefined;
  const supported = supportedLocales.flatMap((tag) => canonicalLocale(tag) ?? []);
  if (supported.includes(locale)) return locale;
  const language = languageOf(locale);
  if (supported.includes(language)) return locale;
  return supported.find((tag) => languageOf(tag) === language);
}

/** The locale an app config asks for: `i18n.defaultLocale`, else the legacy `app.locale`. */
export function configuredLocale(config: AppConfig): string | undefined {
  return config.i18n?.defaultLocale ?? config.app.locale;
}

/**
 * Resolves the UI locale like Web AppBuilder does: the `?locale=` URL
 * parameter, then the app config, then the browser languages, then `en`.
 */
export function resolveLocale({
  search,
  configLocale,
  browserLocales = [],
  supportedLocales,
}: LocaleCandidates): ResolvedLocale {
  const urlLocale = search ? new URLSearchParams(search).get('locale') : null;
  const candidates: [string | null | undefined, LocaleSource][] = [
    [urlLocale, 'url'],
    [configLocale, 'config'],
    ...browserLocales.map((locale): [string, LocaleSource] => [locale, 'browser']),
  ];
  for (const [candidate, source] of candidates) {
    if (!candidate) continue;
    const locale = matchLocale(candidate, supportedLocales);
    if (locale) return { locale, source };
  }
  return { locale: DEFAULT_LOCALE, source: 'default' };
}

/** Reads the browser language preferences, if any. */
export function browserLocales(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages.length > 0
    ? navigator.languages
    : navigator.language
      ? [navigator.language]
      : [];
}

/** Sets `<html lang dir>` so assistive technologies, fonts and CSS logical properties follow the locale. */
export function applyDocumentLocale(locale: string): void {
  const root = document.documentElement;
  root.lang = locale;
  root.dir = textDirection(locale);
}
