import type { AppConfig } from '@ignaciofagian/gisbuilder-config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { MapControllerOptions } from './map-controller';

const setStyle = vi.fn();

vi.mock('maplibre-gl', () => ({
  Map: class {
    setStyle = setStyle;
    on() {}
    off() {}
    once() {
      return Promise.resolve();
    }
    remove() {}
    resize() {}
  },
}));
vi.mock('../auth', () => ({
  authManager: {
    configure: () => Promise.resolve(),
    getSnapshot: () => ({ sessions: [] }),
    subscribe: () => () => {},
  },
  transformMapRequest: (url: string) => ({ url }),
}));
vi.mock('../layers/layer-manager', () => ({
  LayerManager: class {
    addAll() {}
    destroy() {}
  },
}));
vi.mock('./image-registry', () => ({
  ImageRegistry: class {
    preload() {
      return Promise.resolve();
    }
    addAllTo() {}
  },
}));

/** Styles being loaded, by basemap id, to answer them in any order. */
const loading = new Map<
  string,
  { resolve: (style: { name: string }) => void; reject: (error: Error) => void }
>();
vi.mock('./basemap', () => ({
  carryOverOperationalContent: undefined,
  resolveBasemapStyle: ({ id }: { id: string }) => {
    if (id === 'initial') return Promise.resolve({ name: id });
    return new Promise((resolve, reject) => loading.set(id, { resolve, reject }));
  },
}));

const { createViewerI18n } = await import('../i18n');
const { MapController } = await import('./map-controller');

async function setup() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const store = createStore(() => ({ activeBasemapId: 'initial', layerConfigs: [] }));
  const onError = vi.fn();
  const controller = await MapController.create({
    container: document.createElement('div'),
    config: {
      map: { basemaps: ['initial', 'slow', 'fast'].map((id) => ({ id })), initialView: {} },
    } as unknown as AppConfig,
    store: store as unknown as MapControllerOptions['store'],
    layerAdapters: {} as MapControllerOptions['layerAdapters'],
    i18n: createViewerI18n(),
    onError,
  });
  store.setState({ activeBasemapId: 'slow' });
  store.setState({ activeBasemapId: 'fast' });
  loading.get('fast')?.resolve({ name: 'fast' });
  await vi.waitFor(() => expect(setStyle).toHaveBeenCalledOnce());
  return { controller, onError };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('MapController basemap switching', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setStyle.mockClear();
    loading.clear();
  });

  it('keeps the last basemap chosen when an earlier one loads later', async () => {
    const { controller, onError } = await setup();
    loading.get('slow')?.resolve({ name: 'slow' });
    await settle();
    expect(setStyle.mock.calls.map(([style]) => style)).toEqual([{ name: 'fast' }]);
    expect(onError).not.toHaveBeenCalled();
    controller.destroy();
  });

  it('does not report the failure of a basemap no longer chosen', async () => {
    const { controller, onError } = await setup();
    loading.get('slow')?.reject(new Error('Not found'));
    await settle();
    expect(onError).not.toHaveBeenCalled();
    controller.destroy();
  });
});
