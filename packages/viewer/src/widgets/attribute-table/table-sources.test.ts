import type { Layer } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import { describe, expect, it, vi } from 'vitest';
import type { SublayerInfo } from '@/core/layers/sublayers';
import type { AttributeColumn } from '@/lib/table/columns';
import { loadTableData, toTable, wfsGetFeatureUrl } from './load-features';
import { queryAllRows, searchWhere } from './server-pages';
import { listTableTargets } from './table-targets';

const layer = (id: string, source: Record<string, unknown>): Layer =>
  ({ id, title: id.toUpperCase(), source }) as unknown as Layer;

const info = (id: number, parentId: number | null, extra: Partial<SublayerInfo> = {}): SublayerInfo => ({
  id,
  name: `L${id}`,
  parentId,
  childIds: [],
  defaultVisibility: true,
  type: 'Feature Layer',
  ...extra,
});

describe('listTableTargets', () => {
  it('lists one target per supported data set', () => {
    const targets = listTableTargets({
      layers: [
        layer('fl', { type: 'arcgis-feature', url: 'https://x/FeatureServer/0' }),
        layer('gj', { type: 'geojson', data: 'a.geojson' }),
        layer('wms', { type: 'wms', url: 'https://x/wms', layers: ['a', 'b'] }),
        layer('vt', { type: 'vector-style', url: 'style.json' }),
        layer('xyz', { type: 'xyz', url: 'https://x/{z}/{x}/{y}.png' }),
      ],
      sublayers: {},
      sourceLayers: () => ['roads'],
    });
    expect(targets.map((target) => [target.key, target.kind, target.title])).toEqual([
      ['fl', 'arcgis', 'FL'],
      ['gj', 'geojson', 'GJ'],
      ['wms/a', 'wfs', 'WMS / a'],
      ['wms/b', 'wfs', 'WMS / b'],
      ['vt/roads', 'vector-tiles', 'VT'],
    ]);
  });

  it('lists only the drawn feature sub-layers of a map service', () => {
    const infos = [
      info(0, null, { type: 'Group Layer', childIds: [1, 2] }),
      info(1, 0),
      info(2, 0),
      info(3, null, { type: 'Raster Layer' }),
    ];
    const targets = listTableTargets({
      layers: [layer('ms', { type: 'arcgis-map-image', url: 'https://x/MapServer' })],
      sublayers: { ms: { infos, visible: [0, 1, 3] } },
      sourceLayers: () => [],
    });
    expect(targets).toMatchObject([{ key: 'ms/1', kind: 'arcgis', sublayerId: 1, title: 'MS / L1' }]);
  });
});

describe('wfsGetFeatureUrl', () => {
  it('turns a WMS endpoint into a WFS GetFeature request', () => {
    const url = new URL(
      wfsGetFeatureUrl('https://geo.example/geoserver/wms?SERVICE=WMS&token=t', 'ws:roads', 50),
    );
    expect(url.pathname).toBe('/geoserver/ows');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      token: 't',
      service: 'WFS',
      version: '1.0.0',
      request: 'GetFeature',
      typeName: 'ws:roads',
      outputFormat: 'application/json',
      srsName: 'EPSG:4326',
      maxFeatures: '51',
    });
  });
});

describe('searchWhere', () => {
  const columns: AttributeColumn[] = [
    { key: 'NAME', label: 'Name', type: 'string' },
    { key: 'POP', label: 'Population', type: 'number' },
  ];

  it('searches text columns, and number columns for numeric terms', () => {
    expect(searchWhere(columns, '')).toBeUndefined();
    expect(searchWhere(columns, "o'h_")).toBe("UPPER(NAME) LIKE '%O''H%'");
    expect(searchWhere(columns, '12')).toBe("UPPER(NAME) LIKE '%12%' OR POP = 12");
  });

  it('matches nothing when no column can be searched', () => {
    expect(searchWhere([{ key: 'POP', label: 'POP', type: 'number' }], 'abc')).toBe('1=0');
  });
});

describe('queryAllRows', () => {
  it('reads every matching row in batches, in the order of the table', async () => {
    const total = 25;
    const requests: URLSearchParams[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const params = new URL(String(input)).searchParams;
        requests.push(params);
        const offset = Number(params.get('resultOffset'));
        const count = Math.min(Number(params.get('resultRecordCount')), total - offset);
        return Response.json({
          features: Array.from({ length: count }, (_, index) => ({
            attributes: { OBJECTID: offset + index, HIDDEN: 'x' },
          })),
        });
      }),
    );
    try {
      const progress: number[] = [];
      const rows = await queryAllRows(
        {
          url: 'https://x/FeatureServer/0',
          where: "type = 'quake'",
          fields: [{ name: 'OBJECTID', type: 'esriFieldTypeOID' }],
          columns: [{ key: 'OBJECTID', label: 'Id', type: 'number' }],
          total,
          maxRecordCount: 10,
        },
        { sort: { key: 'OBJECTID', desc: true }, search: '', extent: null },
        new AbortController().signal,
        (loaded) => progress.push(loaded),
      );
      expect(rows).toHaveLength(total);
      expect(rows[24]).toEqual({ OBJECTID: 24 });
      expect(progress).toEqual([10, 20, 25]);
      expect(requests[0]?.get('where')).toBe("type = 'quake'");
      expect(requests[0]?.get('orderByFields')).toBe('OBJECTID DESC');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('toTable', () => {
  it('builds rows, columns and bounds', () => {
    const features: Feature[] = [
      { type: 'Feature', properties: { name: 'a', n: 1 }, geometry: { type: 'Point', coordinates: [1, 2] } },
      { type: 'Feature', properties: { name: 'b', n: 2 }, geometry: null as unknown as Feature['geometry'] },
    ];
    const table = toTable(features, { truncated: false, partial: true });
    expect(table.columns.map((column) => column.key)).toEqual(['name', 'n']);
    expect(table.rows).toEqual([
      { index: 0, values: { name: 'a', n: 1 } },
      { index: 1, values: { name: 'b', n: 2 } },
    ]);
    expect(table.bounds).toEqual([[1, 2, 1, 2], null]);
    expect(table.partial).toBe(true);
  });
});

describe('loadTableData', () => {
  const t = ((key: string) => key) as unknown as Parameters<typeof loadTableData>[3];
  const map = {} as Parameters<typeof loadTableData>[4];
  const point = (name: string, mag: number): Feature => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [0, 0] },
    properties: { name, mag },
  });

  it('keeps only the GeoJSON features that pass the filters on the layer', async () => {
    const data = { type: 'FeatureCollection', features: [point('a', 3), point('b', 6), point('c', 7)] };
    const target = {
      key: 'gj',
      title: 'GJ',
      kind: 'geojson' as const,
      layer: layer('gj', { type: 'geojson', data }),
    };
    const result = await loadTableData(target, 100, new AbortController().signal, t, map, 'mag >= 5');
    expect(result.mode === 'all' && result.table.rows.map((row) => row.values.name)).toEqual(['b', 'c']);
  });

  it('sends the filters on the layer to ArcGIS with its own definition', async () => {
    const requests: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        requests.push(url.searchParams.get('where') ?? '(info)');
        const body = url.pathname.endsWith('/query')
          ? { type: 'FeatureCollection', features: [point('b', 6)] }
          : { fields: [{ name: 'name', type: 'esriFieldTypeString' }] };
        return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
      }),
    );
    try {
      const target = {
        key: 'fl',
        title: 'FL',
        kind: 'arcgis' as const,
        layer: layer('fl', {
          type: 'arcgis-feature',
          url: 'https://x/FeatureServer/0',
          where: "type = 'quake'",
        }),
      };
      await loadTableData(target, 100, new AbortController().signal, t, map, 'mag >= 5');
      expect(requests).toContain("(type = 'quake') AND (mag >= 5)");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
