import { parseAppConfig, type AppConfig, type AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { PuzzleIcon } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { WidgetRegistry } from '../widgets/registry';
import { resolveWidgets } from '../widgets/resolve';
import { defineWidget } from '../widgets/types';
import {
  configureViewerI18n,
  createViewerI18n,
  loadWidgetMessages,
  localeChain,
  setI18nOverrides,
  widgetNamespace,
  widgetText,
} from './i18n';
import { widgetMessages, type WidgetMessages } from './messages';

const messages: WidgetMessages = {
  en: () =>
    Promise.resolve({
      default: {
        title: 'Fake',
        count_one: '{{count}} thing',
        count_other: '{{count}} things',
        nested: { a: 'A' },
      },
    }),
  es: () =>
    Promise.resolve({
      default: {
        title: 'Falso',
        count_one: '{{count}} cosa',
        count_many: '{{count}} de cosas',
        count_other: '{{count}} cosas',
      },
    }),
};

const fakeWidget = defineWidget({
  type: 'fake',
  title: 'Fake',
  description: 'A fake widget.',
  icon: PuzzleIcon,
  configSchema: z.object({}),
  placements: ['panel'],
  component: () => null,
  messages,
});

function makeConfig(overrides: Partial<AppConfigInput> = {}): AppConfig {
  const result = parseAppConfig({
    schemaVersion: 1,
    app: { title: 'i18n test' },
    map: {
      initialView: { center: [0, 0], zoom: 2 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    widgets: [{ id: 'fake-1', type: 'fake', placement: { type: 'panel', order: 0 } }],
    ...overrides,
  });
  if (!result.success) throw new Error(result.issues.join('\n'));
  return result.data;
}

const registry = new WidgetRegistry().register(fakeWidget);

describe('createViewerI18n', () => {
  it('ships the core namespace in English and Spanish', () => {
    expect(createViewerI18n('en').t('bootstrap.loading')).toBe('Loading application');
    expect(createViewerI18n('es').t('bootstrap.loading')).toBe('Cargando la aplicación');
  });

  it('falls back from a regional locale to its language, then to English', () => {
    const i18n = createViewerI18n('es-UY');
    expect(i18n.t('bootstrap.loading')).toBe('Cargando la aplicación');
    expect(createViewerI18n('fr').t('bootstrap.loading')).toBe('Loading application');
  });
});

describe('widget messages', () => {
  it('loads the current locale and English, once', async () => {
    const en = vi.fn(messages.en);
    const es = vi.fn(messages.es);
    const i18n = createViewerI18n('es-MX');
    const pending = loadWidgetMessages(i18n, 'fake', { en, es });
    expect(pending).toBeInstanceOf(Promise);
    expect(loadWidgetMessages(i18n, 'fake', { en, es })).toBe(pending);
    await pending;
    expect(loadWidgetMessages(i18n, 'fake', { en, es })).toBeNull();
    expect(en).toHaveBeenCalledTimes(1);
    expect(es).toHaveBeenCalledTimes(1);

    const ns = widgetNamespace('fake');
    expect(i18n.t('title', { ns })).toBe('Falso');
    // Missing in Spanish: English fallback.
    expect(i18n.t('nested.a', { ns })).toBe('A');
    expect(i18n.t('count', { ns, count: 1 })).toBe('1 cosa');
    expect(i18n.t('count', { ns, count: 3 })).toBe('3 cosas');
  });

  it('translates the title and description, falling back to the definition', async () => {
    const i18n = createViewerI18n('es');
    expect(widgetText(i18n, fakeWidget, 'title')).toBe('Fake');
    await loadWidgetMessages(i18n, 'fake', messages);
    expect(widgetText(i18n, fakeWidget, 'title')).toBe('Falso');
    expect(widgetText(i18n, fakeWidget, 'description')).toBe('A fake widget.');
  });

  it('builds loaders from import.meta.glob results and requires English', () => {
    const loader = () => Promise.resolve({});
    expect(
      Object.keys(widgetMessages({ './nls/en.json': loader, './nls/pt-BR.json': loader })).sort(),
    ).toEqual(['en', 'pt-BR']);
    expect(() => widgetMessages({ './nls/es.json': loader })).toThrow(/en\.json/);
    expect(() => widgetMessages({ './nls/strings.txt': loader })).toThrow(/nls\/<locale>\.json/);
  });

  it('orders the locales to load from the most specific', () => {
    expect(localeChain('es-UY', ['en', 'es'])).toEqual(['es', 'en']);
    expect(localeChain('pt-BR', ['en', 'pt-BR', 'pt'])).toEqual(['pt-BR', 'pt', 'en']);
    expect(localeChain('en', ['en', 'es'])).toEqual(['en']);
  });
});

describe('overrides', () => {
  it('replace core and widget strings, including nested keys', async () => {
    const i18n = createViewerI18n('es');
    await loadWidgetMessages(i18n, 'fake', messages);
    setI18nOverrides(i18n, {
      es: { core: { 'bootstrap.loading': 'Un momento…' }, 'widget.fake': { title: 'Mi widget' } },
      en: { 'widget.fake': { 'nested.a': 'Custom A' } },
    });
    expect(i18n.t('bootstrap.loading')).toBe('Un momento…');
    expect(i18n.t('bootstrap.errorTitle')).toBe('No se pudo cargar la aplicación');
    expect(i18n.t('title', { ns: 'widget.fake' })).toBe('Mi widget');
    expect(i18n.t('nested.a', { ns: 'widget.fake' })).toBe('Custom A');
  });

  it('apply to widget namespaces loaded afterwards', async () => {
    const i18n = createViewerI18n('en');
    setI18nOverrides(i18n, { en: { 'widget.fake': { title: 'Renamed' } } });
    await loadWidgetMessages(i18n, 'fake', messages);
    expect(i18n.t('title', { ns: 'widget.fake' })).toBe('Renamed');
  });

  it('are replaced, not accumulated, when set again', () => {
    const i18n = createViewerI18n('en');
    setI18nOverrides(i18n, { en: { core: { 'bootstrap.loading': 'First' } } });
    setI18nOverrides(i18n, { en: { core: { 'bootstrap.errorTitle': 'Second' } } });
    expect(i18n.t('bootstrap.loading')).toBe('Loading application');
    expect(i18n.t('bootstrap.errorTitle')).toBe('Second');
    setI18nOverrides(i18n, undefined);
    expect(i18n.t('bootstrap.errorTitle')).toBe('The application could not be loaded');
  });

  it('target a regional locale without touching its language', () => {
    const i18n = createViewerI18n('es-UY');
    setI18nOverrides(i18n, { 'es-uy': { core: { 'bootstrap.loading': 'Aguarde' } } });
    expect(i18n.t('bootstrap.loading')).toBe('Aguarde');
    expect(i18n.t('bootstrap.loading', { lng: 'es' })).toBe('Cargando la aplicación');
  });
});

describe('configureViewerI18n', () => {
  it('resolves the locale from the config, applies overrides and loads widget titles', async () => {
    const i18n = createViewerI18n('en');
    const config = makeConfig({
      i18n: { defaultLocale: 'es', overrides: { es: { 'widget.fake': { title: 'Herramienta' } } } },
    });
    const resolved = await configureViewerI18n(i18n, config, registry, {
      search: '',
      browserLocales: ['en'],
    });
    expect(resolved).toEqual({ locale: 'es', source: 'config' });
    expect(i18n.language).toBe('es');

    const [widget] = resolveWidgets(config.widgets, registry, i18n);
    expect(widget?.title).toBe('Herramienta');
  });

  it('lets the URL win over the config and keeps instance titles', async () => {
    const i18n = createViewerI18n('es');
    const config = makeConfig({
      app: { title: 'Legacy locale', locale: 'es' },
      widgets: [{ id: 'fake-1', type: 'fake', title: 'Configured', placement: { type: 'panel', order: 0 } }],
    });
    const resolved = await configureViewerI18n(i18n, config, registry, {
      search: '?locale=en',
      browserLocales: [],
    });
    expect(resolved.locale).toBe('en');
    expect(resolveWidgets(config.widgets, registry, i18n)[0]?.title).toBe('Configured');
  });

  it('translates widget resolution errors', async () => {
    const i18n = createViewerI18n('es');
    const config = makeConfig({
      widgets: [{ id: 'x', type: 'missing', placement: { type: 'panel', order: 0 } }],
    });
    const [widget] = resolveWidgets(config.widgets, registry, i18n);
    expect(widget?.status === 'error' && widget.error).toBe('Tipo de widget desconocido "missing"');
  });
});
