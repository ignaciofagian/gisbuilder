import { describe, expect, it } from 'vitest';
import { matchLocale, resolveLocale, textDirection } from './locale';

const supportedLocales = ['en', 'es'];

describe('resolveLocale', () => {
  it('prefers the ?locale= URL parameter', () => {
    expect(
      resolveLocale({
        search: '?config=app.json&locale=es',
        configLocale: 'en',
        browserLocales: ['en-US'],
        supportedLocales,
      }),
    ).toEqual({ locale: 'es', source: 'url' });
  });

  it('then uses the config locale', () => {
    expect(
      resolveLocale({ search: '', configLocale: 'es', browserLocales: ['en-US'], supportedLocales }),
    ).toEqual({
      locale: 'es',
      source: 'config',
    });
  });

  it('then the first supported browser language', () => {
    expect(resolveLocale({ browserLocales: ['fr-FR', 'es-AR', 'en'], supportedLocales })).toEqual({
      locale: 'es-AR',
      source: 'browser',
    });
  });

  it('falls back to English', () => {
    expect(resolveLocale({ browserLocales: ['fr', 'de'], supportedLocales })).toEqual({
      locale: 'en',
      source: 'default',
    });
    expect(resolveLocale({ supportedLocales })).toEqual({ locale: 'en', source: 'default' });
  });

  it('skips unsupported and invalid candidates', () => {
    expect(
      resolveLocale({
        search: '?locale=fr',
        configLocale: 'not a locale',
        browserLocales: ['es'],
        supportedLocales,
      }),
    ).toEqual({ locale: 'es', source: 'browser' });
  });

  it('keeps the region of a supported language, for number and date formatting', () => {
    expect(resolveLocale({ configLocale: 'en-US', supportedLocales }).locale).toBe('en-US');
    expect(resolveLocale({ search: '?locale=es-uy', supportedLocales }).locale).toBe('es-UY');
  });

  it('honours an app-specific list of supported locales', () => {
    expect(resolveLocale({ browserLocales: ['en-GB', 'es'], supportedLocales: ['es'] })).toEqual({
      locale: 'es',
      source: 'browser',
    });
  });
});

describe('matchLocale', () => {
  it('matches exact tags, languages and regional variants', () => {
    expect(matchLocale('es', ['en', 'es'])).toBe('es');
    expect(matchLocale('ES-mx', ['en', 'es'])).toBe('es-MX');
    expect(matchLocale('pt', ['en', 'pt-BR'])).toBe('pt-BR');
    expect(matchLocale('fr', ['en', 'es'])).toBeUndefined();
    expect(matchLocale('???', ['en'])).toBeUndefined();
  });
});

describe('textDirection', () => {
  it('is rtl for Arabic, Hebrew and Persian', () => {
    expect(textDirection('ar')).toBe('rtl');
    expect(textDirection('he-IL')).toBe('rtl');
    expect(textDirection('fa')).toBe('rtl');
    expect(textDirection('es')).toBe('ltr');
    expect(textDirection('en-US')).toBe('ltr');
  });
});
