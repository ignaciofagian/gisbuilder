import { describe, expect, it } from 'vitest';
import { parseAppConfig } from '../parse.ts';
import type { AppConfigInput } from './app.ts';

function minimalConfig(overrides: Partial<AppConfigInput> = {}): AppConfigInput {
  return {
    schemaVersion: 1,
    app: { title: 'Test app' },
    map: {
      initialView: { center: [-56.16, -34.9], zoom: 10 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    ...overrides,
  };
}

describe('parseAppConfig', () => {
  it('applies defaults to a minimal config', () => {
    const result = parseAppConfig(minimalConfig());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.theme.mode).toBe('light');
    expect(result.data.layout).toEqual({
      theme: 'foldable',
      header: true,
      panelWidth: 360,
      dockHeight: 280,
      mapButtons: 'horizontal',
    });
    expect(result.data.layers).toEqual([]);
    expect(result.data.map.glyphs).toContain('{fontstack}');
  });

  it('rejects a minimum zoom above the maximum', () => {
    const config = minimalConfig();
    config.map.minZoom = 15;
    config.map.maxZoom = 10;
    expect(parseAppConfig(config).success).toBe(false);
    config.map.maxZoom = 15;
    expect(parseAppConfig(config).success).toBe(true);
  });

  it('rejects an active basemap that does not exist', () => {
    const config = minimalConfig();
    config.map.activeBasemapId = 'missing';
    const result = parseAppConfig(config);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join('\n')).toContain('activeBasemapId');
  });

  it('requires style layers for GeoJSON sources', () => {
    const result = parseAppConfig(
      minimalConfig({
        layers: [{ id: 'parcels', title: 'Parcels', source: { type: 'geojson', data: 'parcels.geojson' } }],
      }),
    );
    expect(result.success).toBe(false);
  });

  it('lets ArcGIS feature layers fall back to the service symbology', () => {
    const result = parseAppConfig(
      minimalConfig({
        layers: [
          {
            id: 'wells',
            title: 'Wells',
            source: { type: 'arcgis-feature', url: 'https://h/arcgis/rest/services/W/FeatureServer/0' },
          },
        ],
      }),
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.layers[0]?.style).toEqual([]);
  });

  it('defaults group visibility and the map service sub-layer tree to visible', () => {
    const result = parseAppConfig(
      minimalConfig({
        layerGroups: [{ id: 'base', title: 'Base' }],
        layers: [
          {
            id: 'service',
            title: 'Service',
            groupId: 'base',
            source: { type: 'arcgis-map-image', url: 'https://h/arcgis/rest/services/S/MapServer' },
          },
        ],
      }),
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.layerGroups[0]?.visible).toBe(true);
    const source = result.data.layers[0]?.source;
    expect(source?.type === 'arcgis-map-image' && source.showSublayers).toBe(true);
  });

  it('rejects duplicated layer ids and unknown groups', () => {
    const layer = {
      id: 'tiles',
      title: 'Tiles',
      groupId: 'nope',
      source: { type: 'raster-tiles' as const, tiles: ['https://t/{z}/{x}/{y}.png'] },
    };
    const result = parseAppConfig(minimalConfig({ layers: [layer, layer] }));
    expect(result.success).toBe(false);
    if (result.success) return;
    const message = result.issues.join('\n');
    expect(message).toContain('Duplicated id "tiles"');
    expect(message).toContain('Unknown layer group "nope"');
  });

  it('keeps unknown widget configs untouched for the widget to validate', () => {
    const result = parseAppConfig(
      minimalConfig({
        widgets: [{ id: 'custom', type: 'acme-widget', placement: { type: 'overlay' }, config: { foo: 1 } }],
      }),
    );
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.widgets[0]?.config).toEqual({ foo: 1 });
  });
});
