import { parseAppConfig } from '@ignaciofagian/gisbuilder-config';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MapControllerContext, ViewerContext, type ViewerContextValue } from '@/core/context';
import { configureViewerI18n, createViewerI18n, ViewerI18nProvider } from '@/core/i18n';
import type { MapController } from '@/core/map/map-controller';
import { resolveWidgets } from '@/core/widgets/resolve';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import { createDefaultWidgetRegistry } from '../index';

const search = vi.hoisted(() => vi.fn<(request: { text: string }) => Promise<unknown[]>>());
vi.mock('./providers/providers', () => ({
  createSearchProvider: () => ({ title: 'Places', search }),
}));
vi.mock('maplibre-gl', async (original) => ({
  ...(await original<object>()),
  Marker: class {
    setLngLat = () => this;
    addTo = () => this;
    remove = () => this;
  },
}));

const flyTo = vi.fn();
const bounds = { getWest: () => 0, getSouth: () => 0, getEast: () => 1, getNorth: () => 1 };

beforeEach(async () => {
  flyTo.mockReset();
  search.mockReset().mockImplementation(async ({ text }) => [{ label: text, center: [text.length, 0] }]);
  const result = parseAppConfig({
    schemaVersion: 1,
    app: { title: 'Search test', locale: 'en' },
    map: {
      initialView: { center: [0, 0], zoom: 2 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    widgets: [{ id: 'search', type: 'search', placement: { type: 'panel' }, config: { showPopup: false } }],
  });
  if (!result.success) throw new Error(result.issues.join('\n'));
  const registry = createDefaultWidgetRegistry();
  const i18n = createViewerI18n();
  await configureViewerI18n(i18n, result.data, registry, { search: '', browserLocales: [] });
  const [widget] = resolveWidgets(result.data.widgets, registry, i18n);
  render(
    <ViewerI18nProvider i18n={i18n}>
      <ViewerContext value={{ config: result.data } as unknown as ViewerContextValue}>
        <MapControllerContext value={{ map: { getBounds: () => bounds, flyTo } } as unknown as MapController}>
          <WidgetHost widget={widget!} />
        </MapControllerContext>
      </ViewerContext>
    </ViewerI18nProvider>,
  );
  await screen.findByRole('combobox', {}, { timeout: 10_000 });
  vi.useFakeTimers();
}, 15_000);

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const box = () => screen.getByRole('combobox');
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const enter = () => fireEvent.keyDown(box(), { key: 'Enter' });
const settle = () => act(() => vi.advanceTimersByTimeAsync(1000));

it('goes to the first result of the text written, never to one of the previous text', async () => {
  type('Salto');
  await settle();
  type('Paris, France');
  enter();
  expect(flyTo).not.toHaveBeenCalled();
  await settle();
  enter();
  expect(flyTo).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ center: [13, 0] }));
});

it('searches a picked text again after clearing it', async () => {
  type('Salto');
  await settle();
  enter();
  await settle();
  expect(search).toHaveBeenCalledOnce();
  type('');
  type('Salto');
  await settle();
  expect(search).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('option')).toBeTruthy();
});
