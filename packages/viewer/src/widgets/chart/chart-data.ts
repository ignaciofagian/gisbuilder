import type { Chart, ChartStatistic } from '@ignaciofagian/gisbuilder-config';
import { combineWhere } from '@/core/layers/filters';
import { arcgisRequest, envelopeParams, getFeatureLayerInfo, type FieldInfo } from '@/lib/arcgis-rest';
import type { BoundingBox } from '@/lib/geometry';
import { queryLayerFeatures, resolveQueryableSource, type LayerTarget } from '@/lib/layer-features';
import { trimTrailingSlash } from '@/lib/url';

export interface ChartSeries {
  /** Field the series comes from (a value field, or `count`). */
  field: string;
  values: (number | null)[];
}

/** Entries (`labels`) and one or more series of values, aligned with them. */
export interface ChartData {
  labels: string[];
  series: ChartSeries[];
  /** Entries left out by `maxEntries`. */
  omitted: number;
  /** The data was capped by the feature limit, so the chart may be incomplete. */
  truncated: boolean;
}

/** Most features asked to a server for charts computed in the browser. */
export const MAX_CHART_FEATURES = 5000;

const COUNT = 'count';

type Row = Readonly<Record<string, unknown>>;

/** A row's value for `field`, matched case-insensitively (services differ in the case they return). */
export function rowValue(row: Row, field: string): unknown {
  if (field in row) return row[field];
  const lower = field.toLowerCase();
  const key = Object.keys(row).find((candidate) => candidate.toLowerCase() === lower);
  return key === undefined ? undefined : row[key];
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toLabel(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  return String(value);
}

/** Combines numbers with a statistic. `null` when there is nothing to combine (except for counts). */
export function combine(values: readonly (number | null)[], statistic: ChartStatistic): number | null {
  if (statistic === 'count') return values.filter((value) => value !== null).length;
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length === 0) return null;
  switch (statistic) {
    case 'sum':
      return numbers.reduce((total, value) => total + value, 0);
    case 'avg':
      return numbers.reduce((total, value) => total + value, 0) / numbers.length;
    case 'min':
      return numbers.reduce((low, value) => Math.min(low, value));
    case 'max':
      return numbers.reduce((high, value) => Math.max(high, value));
  }
}

/** Series fields of a chart: its value fields, or the feature count. */
export function seriesFields(chart: Chart): string[] {
  if (chart.mode === 'category' && chart.statistic === 'count') return [COUNT];
  return chart.valueFields;
}

/** Chart data computed in the browser from feature attributes, before sorting and capping. */
export function aggregateRows(rows: readonly Row[], chart: Chart): Omit<ChartData, 'omitted' | 'truncated'> {
  const fields = seriesFields(chart);

  if (chart.mode === 'feature') {
    return {
      labels: rows.map((row) => toLabel(rowValue(row, chart.labelField ?? ''))),
      series: fields.map((field) => ({ field, values: rows.map((row) => toNumber(rowValue(row, field))) })),
    };
  }

  if (chart.mode === 'field') {
    return {
      labels: [...fields],
      series: [
        {
          field: chart.statistic,
          values: fields.map((field) =>
            combine(
              rows.map((row) => toNumber(rowValue(row, field))),
              chart.statistic,
            ),
          ),
        },
      ],
    };
  }

  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const label = toLabel(rowValue(row, chart.categoryField ?? ''));
    const group = groups.get(label);
    if (group) group.push(row);
    else groups.set(label, [row]);
  }
  const labels = [...groups.keys()];
  return {
    labels,
    series: fields.map((field) => ({
      field,
      values: labels.map((label) => {
        const group = groups.get(label) ?? [];
        return field === COUNT
          ? group.length
          : combine(
              group.map((row) => toNumber(rowValue(row, field))),
              chart.statistic,
            );
      }),
    })),
  };
}

/** Sorts the entries as configured and keeps the first `maxEntries`. */
export function finishChartData(
  data: Omit<ChartData, 'omitted' | 'truncated'>,
  chart: Chart,
  truncated: boolean,
): ChartData {
  let order = data.labels.map((_, index) => index);
  if (chart.sortBy !== 'none' && chart.mode !== 'field') {
    const first = data.series[0]?.values ?? [];
    const direction = chart.sortOrder === 'asc' ? 1 : -1;
    order = order.sort((a, b) => {
      if (chart.sortBy === 'label') {
        return direction * data.labels[a]!.localeCompare(data.labels[b]!, undefined, { numeric: true });
      }
      return direction * ((first[a] ?? -Infinity) - (first[b] ?? -Infinity));
    });
  }
  const kept = order.slice(0, chart.maxEntries);
  return {
    labels: kept.map((index) => data.labels[index]!),
    series: data.series.map((series) => ({
      ...series,
      values: kept.map((index) => series.values[index] ?? null),
    })),
    omitted: order.length - kept.length,
    truncated,
  };
}

const DATE_FIELD_TYPES = new Set([
  'esriFieldTypeDate',
  'esriFieldTypeDateOnly',
  'esriFieldTypeTimestampOffset',
]);

/**
 * A date value (epoch milliseconds, as ArcGIS returns dates) as `YYYY-MM-DD`,
 * plus `HH:mm` when it has a time of day: readable in every language, and
 * sorting as text keeps the dates in order.
 */
export function dateLabel(label: string): string {
  const time = Number(label);
  if (label === '' || !Number.isFinite(time)) return label;
  const iso = new Date(time).toISOString();
  const day = iso.slice(0, 10);
  const clock = iso.slice(11, 16);
  return clock === '00:00' ? day : `${day} ${clock}`;
}

/** Labels as people read them: names of coded values instead of codes, dates instead of timestamps. */
export function displayLabels(
  labels: string[],
  fields: readonly FieldInfo[] | undefined,
  field: string | undefined,
): string[] {
  const info = fields?.find((candidate) => candidate.name.toLowerCase() === field?.toLowerCase());
  if (info && DATE_FIELD_TYPES.has(info.type)) return labels.map(dateLabel);
  if (info?.domain?.type !== 'codedValue') return labels;
  const names = new Map(info.domain.codedValues.map((coded) => [String(coded.code), coded.name]));
  return labels.map((label) => names.get(label) ?? label);
}

const ESRI_STATISTICS: Record<ChartStatistic, string> = {
  count: 'count',
  sum: 'sum',
  avg: 'avg',
  min: 'min',
  max: 'max',
};

/** Statistics computed by the ArcGIS server (`category` and `field` modes): exact, whatever the layer size. */
async function serverStatistics(
  url: string,
  where: string,
  chart: Chart,
  bbox: BoundingBox | null,
  signal: AbortSignal,
): Promise<Omit<ChartData, 'omitted' | 'truncated'>> {
  const info = await getFeatureLayerInfo(url, signal);
  const fields = seriesFields(chart);
  // Counting the category field would leave out the features without a category.
  const objectId =
    info.objectIdField ?? info.fields?.find((field) => field.type === 'esriFieldTypeOID')?.name;
  const counted = objectId ?? chart.categoryField ?? 'OBJECTID';
  const statistics = fields.map((field, index) => ({
    statisticType: ESRI_STATISTICS[field === COUNT ? 'count' : chart.statistic],
    onStatisticField: field === COUNT ? counted : field,
    outStatisticFieldName: `gb_value_${index}`,
  }));
  const grouped = chart.mode === 'category' ? { groupByFieldsForStatistics: chart.categoryField } : {};
  const response = await arcgisRequest<{ features?: { attributes?: Row }[] }>(
    `${trimTrailingSlash(url)}/query`,
    {
      where,
      outStatistics: JSON.stringify(statistics),
      ...grouped,
      returnGeometry: false,
      ...envelopeParams(bbox),
    },
    signal,
  );
  const rows = (response.features ?? []).map((feature) => feature.attributes ?? {});

  if (chart.mode === 'field') {
    const row = rows[0] ?? {};
    return {
      labels: [...fields],
      series: [
        {
          field: chart.statistic,
          values: fields.map((_, index) => toNumber(rowValue(row, `gb_value_${index}`))),
        },
      ],
    };
  }
  const labels = rows.map((row) => toLabel(rowValue(row, chart.categoryField ?? '')));
  return {
    labels: displayLabels(labels, info.fields, chart.categoryField),
    series: fields.map((field, index) => ({
      field,
      values: rows.map((row) => toNumber(rowValue(row, `gb_value_${index}`))),
    })),
  };
}

/** Loads the data of one chart from its layer, inside `bbox` when given. */
export async function loadChartData(
  target: LayerTarget,
  chart: Chart,
  bbox: BoundingBox | null,
  signal: AbortSignal,
): Promise<ChartData> {
  const source = resolveQueryableSource(target);
  if (source.kind === 'arcgis' && chart.mode !== 'feature') {
    const where = combineWhere(source.where, chart.where) ?? '1=1';
    return finishChartData(await serverStatistics(source.url, where, chart, bbox, signal), chart, false);
  }

  const outFields = [chart.labelField, chart.categoryField, ...chart.valueFields].filter(
    (field): field is string => !!field,
  );
  if (source.kind === 'arcgis') {
    // One entry per feature: attributes only, never the (possibly huge) geometry.
    const info = await getFeatureLayerInfo(source.url, signal);
    const response = await arcgisRequest<{
      features?: { attributes?: Row }[];
      exceededTransferLimit?: boolean;
    }>(
      `${trimTrailingSlash(source.url)}/query`,
      {
        where: combineWhere(source.where, chart.where) ?? '1=1',
        outFields: outFields.join(','),
        returnGeometry: false,
        resultRecordCount: Math.min(info.maxRecordCount ?? MAX_CHART_FEATURES, MAX_CHART_FEATURES),
        ...envelopeParams(bbox),
      },
      signal,
    );
    const rows = (response.features ?? []).map((feature) => feature.attributes ?? {});
    const data = aggregateRows(rows, chart);
    return finishChartData(
      { ...data, labels: displayLabels(data.labels, info.fields, chart.labelField) },
      chart,
      response.exceededTransferLimit === true,
    );
  }

  const result = await queryLayerFeatures(
    target,
    {
      where: chart.where ?? '1=1',
      outFields,
      // The whole document is already in memory.
      maxFeatures: Infinity,
      ...(bbox ? { spatial: { type: 'extent', bbox } } : {}),
    },
    signal,
  );
  const rows = result.features.map((feature) => feature.properties ?? {});
  const data = aggregateRows(rows, chart);
  const labelField = chart.mode === 'feature' ? chart.labelField : chart.categoryField;
  return finishChartData(
    {
      ...data,
      labels: chart.mode === 'field' ? data.labels : displayLabels(data.labels, result.fields, labelField),
    },
    chart,
    result.truncated,
  );
}
