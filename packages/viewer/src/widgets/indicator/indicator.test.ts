import {
  IndicatorWidgetConfigSchema,
  LayerSchema,
  type IndicatorWidgetConfigInput,
} from '@ignaciofagian/gisbuilder-config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatIndicatorValue, loadIndicatorValue, scaleRatio } from './indicator-data';

const config = (input: Partial<IndicatorWidgetConfigInput> = {}) =>
  IndicatorWidgetConfigSchema.parse({ layerId: 'l', ...input });

const point = (properties: Record<string, unknown>, coordinates: [number, number]) => ({
  type: 'Feature' as const,
  properties,
  geometry: { type: 'Point' as const, coordinates },
});

const countries = LayerSchema.parse({
  id: 'l',
  title: 'Countries',
  style: [{ id: 's', type: 'circle' }],
  source: {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: [
        point({ CASES: 100, REGION: 'south' }, [-58, -34]),
        point({ CASES: 250, REGION: 'south' }, [-70, -33]),
        point({ CASES: 50, REGION: 'north' }, [-99, 19]),
      ],
    },
  },
});

afterEach(() => vi.unstubAllGlobals());

describe('indicator config', () => {
  it('needs a field for statistics other than count', () => {
    expect(IndicatorWidgetConfigSchema.safeParse({ layerId: 'l', statistic: 'sum' }).success).toBe(false);
    expect(IndicatorWidgetConfigSchema.safeParse({ layerId: 'l' }).success).toBe(true);
  });

  it('needs a scale end greater than its start for gauges and bars', () => {
    expect(IndicatorWidgetConfigSchema.safeParse({ layerId: 'l', style: 'gauge' }).success).toBe(false);
    expect(IndicatorWidgetConfigSchema.safeParse({ layerId: 'l', style: 'bar', max: 0 }).success).toBe(false);
    expect(IndicatorWidgetConfigSchema.safeParse({ layerId: 'l', style: 'bar', max: 10 }).success).toBe(true);
  });
});

describe('indicator values', () => {
  it('counts the features', async () => {
    const signal = new AbortController().signal;
    expect(await loadIndicatorValue({ layer: countries }, config(), undefined, null, signal)).toBe(3);
  });

  it('computes a statistic of a field, honoring the where clause and the extent', async () => {
    const signal = new AbortController().signal;
    const sum = config({ statistic: 'sum', field: 'CASES' });
    expect(await loadIndicatorValue({ layer: countries }, sum, undefined, null, signal)).toBe(400);
    expect(await loadIndicatorValue({ layer: countries }, sum, "REGION = 'south'", null, signal)).toBe(350);
    expect(await loadIndicatorValue({ layer: countries }, sum, undefined, [-80, -40, -50, -30], signal)).toBe(
      350,
    );
    const max = config({ statistic: 'max', field: 'CASES' });
    expect(await loadIndicatorValue({ layer: countries }, max, undefined, null, signal)).toBe(250);
  });

  it('uses every feature of a large GeoJSON layer', async () => {
    const layer = LayerSchema.parse({
      id: 'l',
      title: 'Large',
      style: [{ id: 's', type: 'circle' }],
      source: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: Array.from({ length: 200_000 }, (_, index) => point({ CASES: index % 7 }, [0, 0])),
        },
      },
    });
    const value = (statistic: 'max' | 'sum') =>
      loadIndicatorValue(
        { layer },
        config({ statistic, field: 'CASES' }),
        undefined,
        null,
        new AbortController().signal,
      );
    expect(await value('max')).toBe(6);
    expect(await value('sum')).toBe(599_994);
  });

  it('asks the ArcGIS server for the statistic', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes('/query')
        ? { features: [{ attributes: { gb_value_0: 1234.5 } }] }
        : { fields: [], objectIdField: 'OBJECTID' };
      return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const layer = LayerSchema.parse({
      id: 'l',
      title: 'Service',
      style: [{ id: 's', type: 'circle' }],
      source: { type: 'arcgis-feature', url: 'https://example.com/arcgis/rest/services/S/FeatureServer/0' },
    });
    const value = await loadIndicatorValue(
      { layer },
      config({ statistic: 'avg', field: 'CASES' }),
      undefined,
      null,
      new AbortController().signal,
    );
    expect(value).toBe(1234.5);
    const query = fetchMock.mock.calls.map(([input]) => String(input)).find((url) => url.includes('/query'));
    const statistics = new URL(query!).searchParams.get('outStatistics');
    expect(JSON.parse(statistics!)).toEqual([
      { statisticType: 'avg', onStatisticField: 'CASES', outStatisticFieldName: 'gb_value_0' },
    ]);
  });
});

describe('indicator formatting', () => {
  it('formats decimals, separators, prefix and suffix', () => {
    const format = { decimals: 1, digitSeparator: true, prefix: '~', suffix: ' %' };
    expect(formatIndicatorValue(12345.67, format, 'en')).toBe('~12,345.7 %');
    expect(formatIndicatorValue(12345.67, { decimals: 0, digitSeparator: false }, 'en')).toBe('12346');
    expect(formatIndicatorValue(2958886, { decimals: 0, digitSeparator: true }, 'es')).toBe('2.958.886');
  });

  it('places values on the scale', () => {
    expect(scaleRatio(50, 0, 200)).toBe(0.25);
    expect(scaleRatio(-5, 0, 10)).toBe(0);
    expect(scaleRatio(15, 0, 10)).toBe(1);
    expect(scaleRatio(5, 10, 10)).toBe(0);
  });
});
