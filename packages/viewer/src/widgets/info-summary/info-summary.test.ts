import { LayerSchema, type InfoSummaryLayer, type LayerInput } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countLayerFeatures, sortByField } from '@/lib/layer-features';
import {
  featureTitleTemplate,
  isSublayerShown,
  mergeFields,
  popupFields,
  queryExtent,
  sortFieldOf,
  summaryLayerKey,
  unlistedCount,
} from './summary';

function bounds(west: number, south: number, east: number, north: number) {
  return { getWest: () => west, getSouth: () => south, getEast: () => east, getNorth: () => north };
}

function layer(input: Partial<LayerInput> & Pick<LayerInput, 'source'>) {
  return LayerSchema.parse({ id: 'l', title: 'Layer', style: [{ id: 's', type: 'circle' }], ...input });
}

const entry = (patch: Partial<InfoSummaryLayer> = {}): InfoSummaryLayer => ({
  layerId: 'l',
  fields: [],
  ...patch,
});

afterEach(() => vi.unstubAllGlobals());

describe('queryExtent', () => {
  it('keeps a regular view as is', () => {
    expect(queryExtent(bounds(-58, -35, -55, -33))).toEqual([-58, -35, -55, -33]);
  });

  it('widens views that wrap around the world and clamps latitudes', () => {
    expect(queryExtent(bounds(-250, -95, 200, 95))).toEqual([-180, -90, 180, 90]);
    expect(queryExtent(bounds(170, 0, 190, 10))).toEqual([-180, 0, 180, 10]);
  });
});

describe('summarized layer helpers', () => {
  it('keys layers and sub-layers apart', () => {
    expect(summaryLayerKey({ layerId: 'svc' })).toBe('svc');
    expect(summaryLayerKey({ layerId: 'svc', sublayer: 3 })).toBe('svc/3');
  });

  it('titles features with the configured template, else the popup title', () => {
    const feature = layer({
      source: { type: 'geojson', data: 'https://h/data.geojson' },
      popup: { title: '{NAME}', fields: [{ field: 'NAME', label: 'Name' }] },
    });
    expect(featureTitleTemplate(entry(), feature)).toBe('{NAME}');
    expect(featureTitleTemplate(entry({ featureTitle: '{CODE}' }), feature)).toBe('{CODE}');
    expect(popupFields(entry(), feature).map((field) => field.label)).toEqual(['Name']);
  });

  it('uses the sub-layer popup of map image layers', () => {
    const service = layer({
      source: {
        type: 'arcgis-map-image',
        url: 'https://h/arcgis/rest/services/Fires/MapServer',
        sublayerPopups: { '0': { title: 'Fire {FIRE_NAME}' } },
      },
      style: [],
    });
    expect(featureTitleTemplate(entry({ sublayer: 0 }), service)).toBe('Fire {FIRE_NAME}');
    expect(featureTitleTemplate(entry({ sublayer: 1 }), service)).toBeUndefined();
  });

  it('prefers popup field definitions over the service ones', () => {
    const merged = mergeFields(
      [{ field: 'name', label: 'Site', type: 'string' }],
      [
        { field: 'NAME', label: 'NAME', type: 'string' },
        { field: 'COUNT', label: 'Count', type: 'number' },
      ],
    );
    expect(merged.map((field) => field.label)).toEqual(['Site', 'Count']);
  });

  it('counts the features left out of the list', () => {
    expect(unlistedCount(120, 50)).toBe(70);
    expect(unlistedCount(10, 10)).toBe(0);
    expect(unlistedCount(undefined, 50)).toBe(0);
  });

  it('follows sub-layer visibility and scale ranges', () => {
    const state = {
      infos: [
        { id: 0, name: 'Fires', parentId: null, childIds: [], defaultVisibility: true, minScale: 1_000_000 },
        { id: 1, name: 'Perimeters', parentId: null, childIds: [], defaultVisibility: true },
      ],
      visible: [0],
    };
    expect(isSublayerShown(state, 0, 12)).toBe(true);
    expect(isSublayerShown(state, 0, 3)).toBe(false);
    expect(isSublayerShown(state, 1, 12)).toBe(false);
    expect(isSublayerShown(undefined, 1, 12)).toBe(true);
  });
});

describe('countLayerFeatures', () => {
  const points = layer({
    source: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { KIND: 'a' }, geometry: { type: 'Point', coordinates: [1, 1] } },
          { type: 'Feature', properties: { KIND: 'b' }, geometry: { type: 'Point', coordinates: [2, 2] } },
          { type: 'Feature', properties: { KIND: 'a' }, geometry: { type: 'Point', coordinates: [50, 50] } },
        ],
      },
    },
  });

  it('counts GeoJSON features in an extent', async () => {
    expect(await countLayerFeatures({ layer: points }, { where: '1=1' })).toBe(3);
    expect(await countLayerFeatures({ layer: points }, { where: '1=1', bbox: [0, 0, 5, 5] })).toBe(2);
    expect(await countLayerFeatures({ layer: points }, { where: "KIND = 'a'", bbox: [0, 0, 5, 5] })).toBe(1);
  });

  it('asks ArcGIS sub-layers for a count only, within the extent', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return new Response(JSON.stringify({ count: 42 }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
    const service = layer({
      source: {
        type: 'arcgis-map-image',
        url: 'https://h/arcgis/rest/services/Fires/MapServer',
        layerDefs: { '0': "STATUS = 'Active'" },
      },
      style: [],
    });
    const count = await countLayerFeatures(
      { layer: service, sublayer: 0 },
      { where: '1=1', bbox: [1, 2, 3, 4] },
    );
    expect(count).toBe(42);
    const url = new URL(urls[0] ?? '');
    expect(url.pathname).toBe('/arcgis/rest/services/Fires/MapServer/0/query');
    expect(url.searchParams.get('returnCountOnly')).toBe('true');
    expect(url.searchParams.get('geometry')).toBe('1,2,3,4');
    expect(url.searchParams.get('where')).toContain("STATUS = 'Active'");
  });
});

describe('feature order', () => {
  it('sorts by the first field of the title template', () => {
    expect(sortFieldOf('{Facility_Name}')).toBe('Facility_Name');
    expect(sortFieldOf('{ NAME } – {CITY}')).toBe('NAME');
    expect(sortFieldOf('{OPENED:DateString}')).toBe('OPENED');
    expect(sortFieldOf('Site')).toBeUndefined();
    expect(sortFieldOf(undefined)).toBeUndefined();
  });

  it('sorts features naturally, case-insensitively, with blanks last', () => {
    const features: Feature[] = ['b', null, 'Store #10', 'a', 'Store #9', ''].map((name, id) => ({
      type: 'Feature' as const,
      id,
      geometry: { type: 'Point' as const, coordinates: [0, 0] },
      properties: { name },
    }));
    sortByField(features, 'name');
    expect(features.map((feature) => feature.properties?.name)).toEqual([
      'a',
      'b',
      'Store #9',
      'Store #10',
      null,
      '',
    ]);
  });
});
