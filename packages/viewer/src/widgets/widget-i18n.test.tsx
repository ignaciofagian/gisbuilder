import { parseAppConfig } from '@ignaciofagian/gisbuilder-config';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { MapControllerContext } from '@/core/context';
import { configureViewerI18n, createViewerI18n, ViewerI18nProvider } from '@/core/i18n';
import type { MapController } from '@/core/map/map-controller';
import { resolveWidgets } from '@/core/widgets/resolve';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import { createDefaultWidgetRegistry } from './index';

afterEach(cleanup);

function homeConfig(locale: string, title?: string) {
  const result = parseAppConfig({
    schemaVersion: 1,
    app: { title: 'Widget i18n test', locale },
    map: {
      initialView: { center: [0, 0], zoom: 2 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    widgets: [
      {
        id: 'home',
        type: 'home',
        ...(title ? { title } : {}),
        placement: { type: 'map-control', position: 'top-left', order: 0 },
      },
    ],
  });
  if (!result.success) throw new Error(result.issues.join('\n'));
  return result.data;
}

async function renderHome(locale: string, title?: string) {
  const registry = createDefaultWidgetRegistry();
  const config = homeConfig(locale, title);
  const i18n = createViewerI18n();
  await configureViewerI18n(i18n, config, registry, { search: '', browserLocales: [] });
  const [widget] = resolveWidgets(config.widgets, registry, i18n);
  if (!widget) throw new Error('Widget not resolved');
  const controller = { goHome: vi.fn() } as unknown as MapController;
  render(
    <ViewerI18nProvider i18n={i18n}>
      <MapControllerContext value={controller}>
        <TooltipProvider>
          <WidgetHost widget={widget} />
        </TooltipProvider>
      </MapControllerContext>
    </ViewerI18nProvider>,
  );
  return widget;
}

describe('widget translations', () => {
  it('renders a widget in Spanish', async () => {
    const widget = await renderHome('es');
    expect(widget.title).toBe('Extensión predeterminada');
    expect(
      await screen.findByRole('button', { name: 'Extensión predeterminada' }, { timeout: 10_000 }),
    ).toBeTruthy();
  });

  it('renders the same widget in English', async () => {
    await renderHome('en');
    expect(await screen.findByRole('button', { name: 'Default extent' }, { timeout: 10_000 })).toBeTruthy();
  });

  it('keeps a configured instance title over the translation', async () => {
    const widget = await renderHome('es', 'Vista inicial');
    expect(widget.title).toBe('Vista inicial');
    expect(await screen.findByRole('button', { name: 'Vista inicial' }, { timeout: 10_000 })).toBeTruthy();
  });
});
