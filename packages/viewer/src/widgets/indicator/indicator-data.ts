import type { Chart, IndicatorWidgetConfig, NumberFormat } from '@ignaciofagian/gisbuilder-config';
import type { BoundingBox } from '@/lib/geometry';
import { countLayerFeatures, type LayerTarget } from '@/lib/layer-features';
import { loadChartData } from '@/widgets/chart/chart-data';

/**
 * The chart that computes an indicator's statistic: one entry, the statistic
 * of its field over every feature. The chart code already asks the ArcGIS
 * server for statistics, or computes them in the browser for GeoJSON.
 */
export function statisticChart(config: IndicatorWidgetConfig, where: string | undefined): Chart {
  return {
    title: config.label ?? config.layerId,
    layerId: config.layerId,
    ...(config.sublayer !== undefined ? { sublayer: config.sublayer } : {}),
    ...(where ? { where } : {}),
    mode: 'field',
    valueFields: config.field ? [config.field] : [],
    statistic: config.statistic,
    type: 'column',
    sortBy: 'none',
    sortOrder: 'desc',
    maxEntries: 1,
    showValues: false,
  };
}

/** The indicator's value: its statistic over the features matching `where` (inside `bbox` when given). */
export async function loadIndicatorValue(
  target: LayerTarget,
  config: IndicatorWidgetConfig,
  where: string | undefined,
  bbox: BoundingBox | null,
  signal: AbortSignal,
): Promise<number | null> {
  if (config.statistic === 'count') {
    return countLayerFeatures(target, { where: where ?? '1=1', ...(bbox ? { bbox } : {}) }, signal);
  }
  const data = await loadChartData(target, statisticChart(config, where), bbox, signal);
  return data.series[0]?.values[0] ?? null;
}

/** The value as configured: decimals, thousands separator, prefix and suffix. */
export function formatIndicatorValue(value: number, format: NumberFormat, locale: string): string {
  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: format.decimals,
    maximumFractionDigits: format.decimals,
    useGrouping: format.digitSeparator,
  }).format(value);
  return `${format.prefix ?? ''}${number}${format.suffix ?? ''}`;
}

/** Share of the scale the value fills, from 0 to 1 (values outside the scale are clamped). */
export function scaleRatio(value: number, min: number, max: number): number {
  if (!(max > min)) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}
