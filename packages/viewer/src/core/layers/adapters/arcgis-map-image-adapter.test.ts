import { LayerSchema } from '@ignaciofagian/gisbuilder-config';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LayerAdapterContext } from '../types';
import { arcgisMapImageAdapter } from './arcgis-map-image-adapter';

const SERVICE = 'https://h/arcgis/rest/services/S/MapServer';

const METADATA = {
  layers: [
    { id: 0, name: 'Group', parentLayerId: -1, subLayerIds: [1, 2], defaultVisibility: true },
    { id: 1, name: 'A', parentLayerId: 0, subLayerIds: null, defaultVisibility: true },
    { id: 2, name: 'B', parentLayerId: 0, subLayerIds: null, defaultVisibility: false },
    { id: 3, name: 'C', parentLayerId: -1, subLayerIds: null, defaultVisibility: true },
  ],
};

function fakeMap() {
  const tiles: string[][] = [];
  const source = { setTiles: (next: string[]) => tiles.push(next) };
  const map = {
    addSource: vi.fn((_id: string, spec: { tiles: string[] }) => tiles.push(spec.tiles)),
    addLayer: vi.fn(),
    getSource: () => source,
  };
  return { map: map as unknown as MapLibreMap, tiles };
}

function context(map: MapLibreMap, sublayers?: number[]): LayerAdapterContext<'arcgis-map-image'> {
  const layer = LayerSchema.parse({
    id: 'service',
    title: 'Service',
    source: { type: 'arcgis-map-image', url: SERVICE, ...(sublayers ? { sublayers } : {}) },
  });
  return {
    map,
    layer: layer as LayerAdapterContext<'arcgis-map-image'>['layer'],
    sourceId: 'op__service',
    styleLayerIdPrefix: 'op__service__',
    defaultFont: [],
    getBeforeId: () => undefined,
    reportStatus: vi.fn(),
    signal: new AbortController().signal,
    getFilter: () => null,
  };
}

const shown = (url: string | undefined): string | null =>
  url ? new URL(url.replace('{bbox-epsg-3857}', '0')).searchParams.get('layers') : null;

afterEach(() => vi.unstubAllGlobals());

describe('arcgisMapImageAdapter', () => {
  it('reads the sub-layer tree and draws only visible leaves under visible groups', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(Response.json(METADATA)));
    const { map, tiles } = fakeMap();
    const handle = await arcgisMapImageAdapter.add(context(map));

    expect(handle.sublayers?.initialVisible).toEqual([0, 1, 3]);
    expect(shown(tiles.at(-1)?.[0])).toBe('show:1,3');

    handle.onSublayerVisibilityChange?.([1, 2, 3]);
    // The group is off: its leaves are not drawn even though they are on.
    expect(shown(tiles.at(-1)?.[0])).toBe('show:3');
    handle.onSublayerVisibilityChange?.([]);
    expect(shown(tiles.at(-1)?.[0])).toBe('show:-1');
    await expect(
      handle.identify?.({
        lngLat: { lng: 0, lat: 0 } as never,
        point: [0, 0],
        signal: new AbortController().signal,
      }),
    ).resolves.toEqual([]);
  });

  it('starts from the configured sub-layers, turning their groups on', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(Response.json(METADATA)));
    const { map, tiles } = fakeMap();
    const handle = await arcgisMapImageAdapter.add(context(map, [2]));
    expect(handle.sublayers?.initialVisible).toEqual([0, 2]);
    expect(shown(tiles.at(-1)?.[0])).toBe('show:2');
  });

  it('keeps the configured sub-layers when the metadata cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error('offline')));
    const { map, tiles } = fakeMap();
    const handle = await arcgisMapImageAdapter.add(context(map, [2, 3]));
    expect(handle.sublayers).toBeUndefined();
    expect(shown(tiles.at(-1)?.[0])).toBe('show:2,3');
  });
});
