import { afterEach, describe, expect, it, vi } from 'vitest';
import { pixelSizeInDegrees } from '@/core/layers/adapters/arcgis-feature-adapter';
import { queryFeaturesAsGeoJson } from './arcgis-rest';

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

  it('asks for generalized polygons', async () => {
    const queries = stubService('esriGeometryPolygon');
    await queryFeaturesAsGeoJson('https://h/arcgis/rest/services/Gen/FeatureServer/0', query);
    expect(queries[0]).toContain('maxAllowableOffset=0.01');
  });

  it('never generalizes points', async () => {
    const queries = stubService('esriGeometryPoint');
    await queryFeaturesAsGeoJson('https://h/arcgis/rest/services/Pts/FeatureServer/0', query);
    expect(queries[0]).not.toContain('maxAllowableOffset');
  });

  it('uses one screen pixel as the tolerance', () => {
    expect(pixelSizeInDegrees(0)).toBeCloseTo(360 / 512);
    expect(pixelSizeInDegrees(10)).toBeCloseTo(360 / 512 / 1024);
  });
});
