import { LayerSchema, parseAppConfig, type AppConfig, type Layer } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { appendRuntimeLayer, removeRuntimeLayer } from './layer-list';
import { createViewerStore, isLayerDrawn } from './viewer-store';

function geoJsonLayer(id: string): Layer {
  return LayerSchema.parse({
    id,
    title: id,
    source: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    style: [{ id: 'point', type: 'circle' }],
  });
}

function config(layers: Layer[], layerGroups: unknown[] = []): AppConfig {
  const result = parseAppConfig({
    schemaVersion: 1,
    app: { title: 'Test' },
    map: {
      initialView: { center: [0, 0], zoom: 2 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    layers,
    layerGroups,
  });
  if (!result.success) throw new Error(result.issues.join('\n'));
  return result.data;
}

describe('runtime layer list', () => {
  it('appends runtime layers on top of config layers', () => {
    const list = appendRuntimeLayer({ layers: [geoJsonLayer('a')], runtimeLayerIds: [] }, geoJsonLayer('b'));
    expect(list.layers.map((layer) => layer.id)).toEqual(['a', 'b']);
    expect(list.runtimeLayerIds).toEqual(['b']);
  });

  it('rejects duplicated ids', () => {
    expect(() =>
      appendRuntimeLayer({ layers: [geoJsonLayer('a')], runtimeLayerIds: [] }, geoJsonLayer('a')),
    ).toThrow(/already exists/);
  });

  it('never removes config layers', () => {
    const list = { layers: [geoJsonLayer('a')], runtimeLayerIds: [] };
    expect(removeRuntimeLayer(list, 'a')).toBe(list);
  });
});

describe('viewer store runtime layers', () => {
  it('adds, replaces and removes runtime layers with their state', () => {
    const store = createViewerStore(config([geoJsonLayer('base')]));
    store.getState().addRuntimeLayer(geoJsonLayer('added'));
    expect(store.getState().layerConfigs.map((layer) => layer.id)).toEqual(['base', 'added']);
    expect(store.getState().layers.added).toMatchObject({ visible: true, opacity: 1, status: 'idle' });

    const replaced = { ...geoJsonLayer('added'), title: 'Renamed' };
    store.getState().replaceLayerConfig(replaced);
    expect(store.getState().layerConfigs[1]).toBe(replaced);

    store.getState().setLayerFilter('added', 'filter', { where: 'A = 1' });
    store.getState().setSelection('added', ['1']);
    store.getState().removeRuntimeLayer('added');
    expect(store.getState().layerConfigs.map((layer) => layer.id)).toEqual(['base']);
    expect(store.getState().layerFilters.added).toBeUndefined();
    expect(store.getState().selection.added).toBeUndefined();
    expect(store.getState().layers.added).toBeUndefined();
    expect(store.getState().runtimeLayerIds).toEqual([]);
  });

  it('keeps the state untouched when adding a duplicated id', () => {
    const store = createViewerStore(config([geoJsonLayer('base')]));
    const before = store.getState().layerConfigs;
    expect(() => store.getState().addRuntimeLayer(geoJsonLayer('base'))).toThrow();
    expect(store.getState().layerConfigs).toBe(before);
  });
});

describe('viewer store map buttons', () => {
  const withButtons = (): AppConfig => ({
    ...config([]),
    widgets: [
      {
        id: 'about',
        type: 'about',
        enabled: true,
        config: {},
        placement: { type: 'map-button', position: 'top-left', order: 2, openOnStart: true },
      },
      {
        id: 'print',
        type: 'print',
        enabled: false,
        config: {},
        placement: { type: 'map-button', position: 'top-left', order: 0, openOnStart: true },
      },
      {
        id: 'legend',
        type: 'legend',
        enabled: true,
        config: {},
        placement: { type: 'map-button', position: 'top-right', order: 1, openOnStart: true },
      },
    ],
  });

  it('opens the first enabled map button flagged to open on start', () => {
    expect(createViewerStore(withButtons()).getState().openMapButtonId).toBe('legend');
    expect(createViewerStore(config([])).getState().openMapButtonId).toBeNull();
  });

  it('keeps one map button open at a time', () => {
    const store = createViewerStore(withButtons());
    store.getState().setOpenMapButton('about');
    expect(store.getState().openMapButtonId).toBe('about');
    store.getState().setOpenMapButton(null);
    expect(store.getState().openMapButtonId).toBeNull();
  });
});

describe('group and sub-layer visibility', () => {
  it('draws a layer only while every group above it is visible', () => {
    const layer = { ...geoJsonLayer('a'), groupId: 'inner' };
    const store = createViewerStore(
      config(
        [layer],
        [
          { id: 'outer', title: 'Outer' },
          { id: 'inner', title: 'Inner', parentId: 'outer' },
        ],
      ),
    );
    expect(isLayerDrawn(store.getState(), 'a')).toBe(true);
    store.getState().setGroupVisibility('outer', false);
    expect(isLayerDrawn(store.getState(), 'a')).toBe(false);
    // The layer keeps its own visibility.
    expect(store.getState().layers.a?.visible).toBe(true);
    store.getState().setGroupVisibility('outer', true);
    store.getState().setLayerVisibility('a', false);
    expect(isLayerDrawn(store.getState(), 'a')).toBe(false);
  });

  it('records sub-layer trees and their visible ids', () => {
    const store = createViewerStore(config([geoJsonLayer('a')]));
    store.getState().setVisibleSublayers('a', [1]);
    expect(store.getState().sublayers.a).toBeUndefined();
    const infos = [{ id: 1, name: 'One', parentId: null, childIds: [], defaultVisibility: true }];
    store.getState().setSublayerInfos('a', infos, [1]);
    store.getState().setVisibleSublayers('a', []);
    expect(store.getState().sublayers.a).toEqual({ infos, visible: [] });
  });
});
