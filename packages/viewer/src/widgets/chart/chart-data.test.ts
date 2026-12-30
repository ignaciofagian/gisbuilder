import { ChartSchema, LayerSchema, type ChartInput } from '@ignaciofagian/gisbuilder-config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aggregateRows,
  combine,
  dateLabel,
  displayLabels,
  finishChartData,
  loadChartData,
  rowValue,
} from './chart-data';
import { labelStride, niceCeiling, valueDomain } from './ChartView';

const chart = (input: Omit<ChartInput, 'title' | 'layerId'>) =>
  ChartSchema.parse({ title: 'T', layerId: 'l', ...input });

const rows = [
  { TIPO: 'Escuela', ALUMNOS: 120, DOCENTES: 10 },
  { tipo: 'Liceo', alumnos: 300, docentes: 25 },
  { TIPO: 'Escuela', ALUMNOS: 80, DOCENTES: null },
  { TIPO: null, ALUMNOS: 5, DOCENTES: 1 },
];

describe('chart data', () => {
  it('reads fields whatever their case', () => {
    expect(rowValue({ Nombre: 'x' }, 'NOMBRE')).toBe('x');
    expect(rowValue({}, 'NOMBRE')).toBeUndefined();
  });

  it('combines values with a statistic', () => {
    expect(combine([1, 2, null, 3], 'sum')).toBe(6);
    expect(combine([1, 2, null, 3], 'avg')).toBe(2);
    expect(combine([1, 2, null, 3], 'count')).toBe(3);
    expect(combine([null], 'max')).toBeNull();
  });

  it('counts features per category', () => {
    const config = chart({ mode: 'category', categoryField: 'TIPO' });
    const data = finishChartData(aggregateRows(rows, config), config, false);
    expect(data.labels).toEqual(['Escuela', 'Liceo', '']);
    expect(data.series).toEqual([{ field: 'count', values: [2, 1, 1] }]);
  });

  it('sums value fields per category, one series each', () => {
    const config = chart({
      mode: 'category',
      categoryField: 'TIPO',
      statistic: 'sum',
      valueFields: ['ALUMNOS', 'DOCENTES'],
      sortBy: 'label',
      sortOrder: 'asc',
    });
    const data = finishChartData(aggregateRows(rows, config), config, false);
    expect(data.labels).toEqual(['', 'Escuela', 'Liceo']);
    expect(data.series[0]?.values).toEqual([5, 200, 300]);
    expect(data.series[1]?.values).toEqual([1, 10, 25]);
  });

  it('charts one entry per feature and keeps the largest ones', () => {
    const config = chart({ mode: 'feature', labelField: 'TIPO', valueFields: ['ALUMNOS'], maxEntries: 2 });
    const data = finishChartData(aggregateRows(rows, config), config, true);
    expect(data.labels).toEqual(['Liceo', 'Escuela']);
    expect(data.series[0]?.values).toEqual([300, 120]);
    expect(data.omitted).toBe(2);
    expect(data.truncated).toBe(true);
  });

  it('charts a statistic per field in the configured order', () => {
    const config = chart({ mode: 'field', statistic: 'max', valueFields: ['DOCENTES', 'ALUMNOS'] });
    const data = finishChartData(aggregateRows(rows, config), config, false);
    expect(data.labels).toEqual(['DOCENTES', 'ALUMNOS']);
    expect(data.series[0]?.values).toEqual([25, 300]);
  });

  it('rounds axis maxima up to round numbers', () => {
    expect(niceCeiling(87)).toBe(100);
    expect(niceCeiling(52_000_000)).toBe(60_000_000);
    expect(niceCeiling(230)).toBe(250);
    expect(niceCeiling(0)).toBe(1);
    const counts = {
      labels: ['a', 'b'],
      series: [{ field: 'count', values: [1, 3] }],
      omitted: 0,
      truncated: false,
    };
    expect(valueDomain(counts)).toEqual([0, 4]);
    const averages = { ...counts, series: [{ field: 'avg', values: [1.5, 2.9] }] };
    expect(valueDomain(averages)).toEqual([0, 3]);
  });
});

describe('chart schema', () => {
  it('asks for the fields each mode needs', () => {
    const messages = (input: Record<string, unknown>) =>
      ChartSchema.safeParse({ title: 'T', layerId: 'l', ...input }).error?.issues.map((issue) =>
        issue.path.join('.'),
      );
    expect(messages({ mode: 'category' })).toEqual(['categoryField']);
    expect(messages({ mode: 'category', categoryField: 'A', statistic: 'sum' })).toEqual(['valueFields']);
    expect(messages({ mode: 'feature', valueFields: ['A'] })).toEqual(['labelField']);
    expect(messages({ mode: 'field', valueFields: ['A'] })).toBeUndefined();
  });
});

describe('chart labels', () => {
  it('shows dates instead of timestamps, in an order that sorts as text', () => {
    expect(dateLabel(String(Date.UTC(2020, 0, 24)))).toBe('2020-01-24');
    expect(dateLabel(String(Date.UTC(2020, 0, 24, 13, 5)))).toBe('2020-01-24 13:05');
    expect(dateLabel('')).toBe('');
    const fields = [{ name: 'DATA_DATE', type: 'esriFieldTypeDate' }];
    expect(displayLabels([String(Date.UTC(2021, 5, 1))], fields, 'data_date')).toEqual(['2021-06-01']);
  });

  it('shows the names of coded values', () => {
    const fields = [
      {
        name: 'KIND',
        type: 'esriFieldTypeInteger',
        domain: { type: 'codedValue' as const, name: 'Kinds', codedValues: [{ code: 1, name: 'School' }] },
      },
    ];
    expect(displayLabels(['1', '2'], fields, 'KIND')).toEqual(['School', '2']);
  });
});

describe('axis labels', () => {
  it('draws every label of short series and spaces out long ones', () => {
    expect(labelStride(10, 300)).toBe(1);
    expect(labelStride(900, 300)).toBe(36);
    expect(labelStride(0, 300)).toBe(1);
  });
});

describe('charts of ArcGIS layers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('counts by object id, so features without a category count too', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      Response.json(
        String(input).includes('/query')
          ? { features: [{ attributes: { TIPO: null, gb_value_0: 864 } }] }
          : { fields: [{ name: 'FID', type: 'esriFieldTypeOID' }] },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const layer = LayerSchema.parse({
      id: 'l',
      title: 'Service',
      style: [{ id: 's', type: 'circle' }],
      source: { type: 'arcgis-feature', url: 'https://example.com/rest/services/Chart/FeatureServer/0' },
    });
    const data = await loadChartData(
      { layer },
      chart({ mode: 'category', categoryField: 'TIPO' }),
      null,
      new AbortController().signal,
    );
    expect(data.series[0]?.values).toEqual([864]);
    const query = fetchMock.mock.calls.map(([input]) => String(input)).find((url) => url.includes('/query'));
    expect(JSON.parse(new URL(query!).searchParams.get('outStatistics')!)).toEqual([
      { statisticType: 'count', onStatisticField: 'FID', outStatisticFieldName: 'gb_value_0' },
    ]);
  });
});
