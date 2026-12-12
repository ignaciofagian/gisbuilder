import { httpFetch } from '@/core/auth/network';
import type { Layer } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import type { Translate } from '@/core/i18n';
import { getFeatureLayerInfo, queryFeaturesAsGeoJson, type FieldInfo } from '@/lib/arcgis-rest';
import { boundsOf, type BoundingBox } from '@/lib/geometry';
import { toFeatureCollection } from '@/lib/geojson';
import { inferColumns, toCellValue, type AttributeColumn, type CellValue } from './columns';

/** Source types whose features can be listed in the table. */
export const TABLE_SOURCE_TYPES = ['geojson', 'arcgis-feature'] as const;

export function isTableLayer(layer: Layer): boolean {
  return (TABLE_SOURCE_TYPES as readonly string[]).includes(layer.source.type);
}

export interface TableRow {
  /** Position in the loaded features, used as a stable row id. */
  index: number;
  values: Readonly<Record<string, CellValue>>;
}

export interface LoadedTable {
  columns: AttributeColumn[];
  rows: TableRow[];
  features: Feature[];
  /** Bounding box per row (null for features without geometry). */
  bounds: (BoundingBox | null)[];
  /** The feature limit was reached and some features are missing. */
  truncated: boolean;
}

async function loadFeatures(
  layer: Layer,
  maxFeatures: number,
  signal: AbortSignal,
  t: Translate,
): Promise<{ features: Feature[]; truncated: boolean; fields?: FieldInfo[] }> {
  const { source } = layer;
  if (source.type === 'arcgis-feature') {
    const [info, result] = await Promise.all([
      getFeatureLayerInfo(source.url, signal),
      queryFeaturesAsGeoJson(
        source.url,
        {
          where: source.where,
          outFields: source.outFields,
          maxFeatures: Math.min(maxFeatures, source.maxFeatures),
        },
        signal,
      ),
    ]);
    return {
      features: result.collection.features,
      truncated: result.truncated,
      ...(info.fields ? { fields: info.fields } : {}),
    };
  }
  if (source.type === 'geojson') {
    let data: unknown = source.data;
    if (typeof data === 'string') {
      const response = await httpFetch(data, { signal });
      if (!response.ok) throw new Error(t('errors.httpStatus', { status: response.status }));
      data = await response.json();
    }
    const features = toFeatureCollection(data).features;
    return { features: features.slice(0, maxFeatures), truncated: features.length > maxFeatures };
  }
  throw new Error(t('errors.unsupportedSource', { type: source.type }));
}

/** Loads the features of a vector layer and prepares rows for the table. Errors are translated with `t`. */
export async function loadTable(
  layer: Layer,
  maxFeatures: number,
  signal: AbortSignal,
  t: Translate,
): Promise<LoadedTable> {
  const { features, truncated, fields } = await loadFeatures(layer, maxFeatures, signal, t);
  const properties = features.map((feature) => feature.properties ?? {});
  const columns = inferColumns(properties, fields);
  const rows = properties.map((props, index) => ({
    index,
    values: Object.fromEntries(columns.map((column) => [column.key, toCellValue(props[column.key])])),
  }));
  const bounds = features.map((feature) => (feature.geometry ? boundsOf(feature) : null));
  return { columns, rows, features, bounds, truncated };
}

/** Whether two `[west, south, east, north]` boxes overlap. */
export function boxesIntersect(a: BoundingBox, b: BoundingBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}
