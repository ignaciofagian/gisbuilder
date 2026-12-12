import { describe, expect, it } from 'vitest';
import { parseAppConfig } from '../parse.ts';
import type { AppConfigInput } from './app.ts';
import { canonicalLocale } from './i18n.ts';

function config(overrides: Partial<AppConfigInput> = {}): AppConfigInput {
  return {
    schemaVersion: 1,
    app: { title: 'Test app' },
    map: {
      initialView: { center: [0, 0], zoom: 2 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    ...overrides,
  };
}

describe('i18n config', () => {
  it('is optional and leaves the locale unset so the browser language can be used', () => {
    const result = parseAppConfig(config());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.i18n).toBeUndefined();
    expect(result.data.app.locale).toBeUndefined();
  });

  it('keeps the legacy app.locale', () => {
    const result = parseAppConfig(config({ app: { title: 'Legacy', locale: 'en-US' } }));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.app.locale).toBe('en-US');
  });

  it('accepts a default locale, supported locales and overrides', () => {
    const result = parseAppConfig(
      config({
        i18n: {
          defaultLocale: 'es',
          supportedLocales: ['en', 'es-UY'],
          overrides: { es: { core: { 'header.signIn': 'Ingresar' }, 'widget.home': { title: 'Inicio' } } },
        },
      }),
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.i18n?.overrides?.es?.['widget.home']?.title).toBe('Inicio');
  });

  it('rejects invalid language tags', () => {
    const result = parseAppConfig(config({ i18n: { defaultLocale: 'not a locale' } }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join('\n')).toContain('i18n.defaultLocale');
  });

  it('rejects overrides keyed by an invalid language tag', () => {
    const result = parseAppConfig(config({ i18n: { overrides: { 'x y': { core: { a: 'b' } } } } }));
    expect(result.success).toBe(false);
  });

  it('rejects a default locale that is not supported', () => {
    const result = parseAppConfig(config({ i18n: { defaultLocale: 'fr', supportedLocales: ['en', 'es'] } }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join('\n')).toContain('not in supportedLocales');
  });

  it('accepts a regional default locale when its language is supported', () => {
    const result = parseAppConfig(config({ i18n: { defaultLocale: 'es-MX', supportedLocales: ['es'] } }));
    expect(result.success).toBe(true);
  });
});

describe('canonicalLocale', () => {
  it('canonicalizes valid tags and rejects invalid ones', () => {
    expect(canonicalLocale('es-uy')).toBe('es-UY');
    expect(canonicalLocale('EN')).toBe('en');
    expect(canonicalLocale('not a locale')).toBeUndefined();
  });
});
