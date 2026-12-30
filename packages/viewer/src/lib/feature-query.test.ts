import { afterEach, describe, expect, it, vi } from 'vitest';
import { generalizationFor, pixelSizeInDegrees } from '@/core/layers/adapters/arcgis-feature-adapter';
import { getFeatureLayerInfo, queryFeaturesAsGeoJson } from './arcgis-rest';
import { countLayerFeatures, type LayerTarget } from './layer-features';

/** Answers layer info and query requests, recording every query sent. */
function stubService(geometryType: string): string[] {
  const queries: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const body =
        typeof init?.body === 'string'
          ? init.body
          : init?.body instanceof URLSearchParams
            ? init.body.toString()
            : '';
      const json = url.includes('/query')
        ? (queries.push(`${url}&${body}`), { type: 'FeatureCollection', features: [] })
        : { geometryType, maxRecordCount: 1000, advancedQueryCapabilities: { supportsPagination: true } };
      return new Response(JSON.stringify(json), { headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return queries;
}

afterEach(() => vi.unstubAllGlobals());

describe('queryFeaturesAsGeoJson generalization', () => {
  const query = { where: '1=1', outFields: ['*'], maxFeatures: 100, maxAllowableOffset: 0.01 };

  it('asks for generalized polygons and says so', async () => {
    const queries = stubService('esriGeometryPolygon');
    const result = await queryFeaturesAsGeoJson('https://h/arcgis/rest/services/Gen/FeatureServer/0', query);
    expect(queries[0]).toContain('maxAllowableOffset=0.01');
    expect(result.generalizedBy).toBe(0.01);
  });

  it('never generalizes points, so they are never reloaded for detail', async () => {
    const queries = stubService('esriGeometryPoint');
    const result = await queryFeaturesAsGeoJson('https://h/arcgis/rest/services/Pts/FeatureServer/0', query);
    expect(queries[0]).not.toContain('maxAllowableOffset');
    expect(result.generalizedBy).toBeUndefined();
  });

  it('stops refining past street level', () => {
    expect(generalizationFor(18)).toBe(generalizationFor(16));
    expect(generalizationFor(10)).toBe(pixelSizeInDegrees(10));
  });

  it('uses one screen pixel as the tolerance', () => {
    expect(pixelSizeInDegrees(0)).toBeCloseTo(360 / 512);
    expect(pixelSizeInDegrees(10)).toBeCloseTo(360 / 512 / 1024);
  });
});

describe('getFeatureLayerInfo', () => {
  it('serves the next caller when the first one gives up while the info is loading', async () => {
    stubService('esriGeometryPolygon');
    const url = 'https://h/arcgis/rest/services/Shared/FeatureServer/0';
    const first = new AbortController();
    const abandoned = getFeatureLayerInfo(url, first.signal);
    first.abort();
    // Asked right away, as a reload does just after aborting the previous load.
    const next = getFeatureLayerInfo(url);
    await expect(abandoned).rejects.toThrow();
    await expect(next).resolves.toMatchObject({ geometryType: 'esriGeometryPolygon' });
  });
});

describe('countLayerFeatures', () => {
  it('keeps a shared download going when the first widget asking gives up', async () => {
    let answer = (): void => {};
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          answer = () => resolve(Response.json({ type: 'FeatureCollection', features: [] }));
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const layer = {
      id: 'shared',
      source: { type: 'geojson', data: 'https://example.com/shared.geojson' },
    } as unknown as LayerTarget['layer'];
    const first = new AbortController();
    const aborted = countLayerFeatures({ layer }, { where: '1=1' }, first.signal);
    const kept = countLayerFeatures({ layer }, { where: '1=1' }, new AbortController().signal);
    first.abort();
    await expect(aborted).rejects.toThrow();
    answer();
    expect(await kept).toBe(0);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('counts GeoJSON features on both sides of the antimeridian', async () => {
    const points = [175, -150, 10].map((lng) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Point', coordinates: [lng, 55] },
    }));
    const layer = {
      id: 'points',
      source: { type: 'geojson', data: { type: 'FeatureCollection', features: points } },
    } as unknown as LayerTarget['layer'];
    expect(await countLayerFeatures({ layer }, { where: '1=1', bbox: [170, 48, -140, 64] })).toBe(2);
  });
});
