import { httpFetch } from '@/core/auth/network';
import type { Layer } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Translate } from '@/core/i18n';
import { combineWhere } from '@/core/layers/filters';
import {
  ArcGisRequestError,
  arcgisRequest,
  getFeatureLayerInfo,
  queryFeaturesAsGeoJson,
  type FieldInfo,
} from '@/lib/arcgis-rest';
import { boundsOf, splitAtAntimeridian, type BoundingBox } from '@/lib/geometry';
import { toFeatureCollection } from '@/lib/geojson';
import { resolveQueryableSource } from '@/lib/layer-features';
import { compileWhere } from '@/lib/sql-where';
import { trimTrailingSlash } from '@/lib/url';
import { inferColumns, toCellValue, type AttributeColumn, type CellValue } from '@/lib/table/columns';
import { vectorSourceLayers, type TableTarget } from './table-targets';

export interface TableRow {
  /** Position in the loaded features (of the page, for paged tables), used as a stable row id. */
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
  /** Only part of the data could be read (vector tiles: the features of the loaded tiles). */
  partial?: boolean;
}

/** An ArcGIS layer too large to load at once: the table asks the server for one page at a time. */
export interface PagedSource {
  url: string;
  where: string;
  fields: FieldInfo[];
  columns: AttributeColumn[];
  total: number;
  /** Most rows the server returns at once. */
  maxRecordCount?: number;
}

export type TableData = { mode: 'all'; table: LoadedTable } | { mode: 'paged'; source: PagedSource };

/** The ArcGIS layer URL and definition expression of a target. */
export function arcgisTargetSource(target: TableTarget): { url: string; where: string } {
  const source = resolveQueryableSource({
    layer: target.layer,
    ...(target.kind === 'arcgis' && target.sublayerId !== undefined ? { sublayer: target.sublayerId } : {}),
  });
  if (source.kind !== 'arcgis') throw new Error(`Layer "${target.layer.id}" is not an ArcGIS layer`);
  return { url: trimTrailingSlash(source.url), where: source.where ?? '1=1' };
}

/** Rows, bounds and columns of loaded features. */
export function toTable(
  features: Feature[],
  options: {
    truncated: boolean;
    fields?: readonly FieldInfo[];
    partial?: boolean;
    columns?: AttributeColumn[];
  },
): LoadedTable {
  const properties = features.map((feature) => feature.properties ?? {});
  const columns = options.columns ?? inferColumns(properties, options.fields);
  const rows = properties.map((props, index) => ({
    index,
    values: Object.fromEntries(columns.map((column) => [column.key, toCellValue(props[column.key])])),
  }));
  const bounds = features.map((feature) => (feature.geometry ? boundsOf(feature) : null));
  return {
    columns,
    rows,
    features,
    bounds,
    truncated: options.truncated,
    ...(options.partial ? { partial: true } : {}),
  };
}

/**
 * GetFeature URL of the WFS behind a WMS endpoint (GeoServer and MapServer
 * publish both on the same server). Version 1.0.0 keeps longitude/latitude order.
 */
export function wfsGetFeatureUrl(wmsUrl: string, typeName: string, maxFeatures: number): string {
  const url = new URL(wmsUrl);
  url.pathname = url.pathname.replace(/\/wms\/?$/i, '/ows');
  for (const key of [...url.searchParams.keys()]) {
    if (['service', 'request', 'version', 'layers'].includes(key.toLowerCase())) url.searchParams.delete(key);
  }
  url.searchParams.set('service', 'WFS');
  url.searchParams.set('version', '1.0.0');
  url.searchParams.set('request', 'GetFeature');
  url.searchParams.set('typeName', typeName);
  url.searchParams.set('outputFormat', 'application/json');
  url.searchParams.set('srsName', 'EPSG:4326');
  url.searchParams.set('maxFeatures', String(maxFeatures + 1));
  return url.href;
}

/** Features of a vector tile source layer in the loaded tiles, without the duplicates tiles produce. */
export function vectorTileFeatures(map: MapLibreMap, layer: Layer, sourceLayer: string): Feature[] {
  const entry = vectorSourceLayers(map, layer).find((candidate) => candidate.sourceLayer === sourceLayer);
  if (!entry) return [];
  const seen = new Set<string>();
  const features: Feature[] = [];
  for (const feature of map.querySourceFeatures(entry.sourceId, { sourceLayer })) {
    const key = feature.id !== undefined ? `id:${feature.id}` : JSON.stringify(feature.properties);
    if (seen.has(key)) continue;
    seen.add(key);
    features.push({ type: 'Feature', geometry: feature.geometry, properties: { ...feature.properties } });
  }
  return features;
}

function isServerError(error: unknown): boolean {
  return error instanceof ArcGisRequestError && error.code !== undefined && error.code >= 500;
}

async function loadArcgis(
  target: TableTarget,
  maxFeatures: number,
  signal: AbortSignal,
  runtimeWhere: string,
): Promise<TableData> {
  const { url, where: configured } = arcgisTargetSource(target);
  const where = combineWhere(configured, runtimeWhere) ?? '1=1';
  const configuredMax =
    target.layer.source.type === 'arcgis-feature' ? target.layer.source.maxFeatures : maxFeatures;
  const limit = Math.min(maxFeatures, configuredMax);
  const info = await getFeatureLayerInfo(url, signal);
  const fields = info.fields ?? [];
  let count: number | undefined;
  const paged = (total: number): TableData => ({
    mode: 'paged',
    source: {
      url,
      where,
      fields,
      columns: inferColumns([], fields),
      total,
      ...(info.maxRecordCount ? { maxRecordCount: info.maxRecordCount } : {}),
    },
  });
  if (info.advancedQueryCapabilities?.supportsPagination) {
    ({ count } = await arcgisRequest<{ count?: number }>(
      `${url}/query`,
      { where, returnCountOnly: true },
      signal,
    ));
    if (typeof count === 'number' && count > limit) return paged(count);
  }
  let result: Awaited<ReturnType<typeof queryFeaturesAsGeoJson>>;
  try {
    result = await queryFeaturesAsGeoJson(url, { where, outFields: ['*'], maxFeatures: limit }, signal);
  } catch (error) {
    // Large geometries can make the server fail on big batches: page them instead.
    if (typeof count === 'number' && isServerError(error)) return paged(count);
    throw error;
  }
  return {
    mode: 'all',
    table: toTable(result.collection.features, { truncated: result.truncated, fields }),
  };
}

/**
 * Loads the rows of a target that pass `where` (the filters other widgets put
 * on the layer: sent to ArcGIS, evaluated here for GeoJSON). ArcGIS layers with
 * more features than `maxFeatures` are paged on the server instead. Errors
 * are translated with `t`.
 */
export async function loadTableData(
  target: TableTarget,
  maxFeatures: number,
  signal: AbortSignal,
  t: Translate,
  map: MapLibreMap,
  where = '1=1',
): Promise<TableData> {
  const { source } = target.layer;
  switch (target.kind) {
    case 'arcgis':
      return loadArcgis(target, maxFeatures, signal, where);
    case 'geojson': {
      if (source.type !== 'geojson') break;
      let data: unknown = source.data;
      if (typeof data === 'string') {
        const response = await httpFetch(data, { signal });
        if (!response.ok) throw new Error(t('errors.httpStatus', { status: response.status }));
        data = await response.json();
      }
      const test = compileWhere(where);
      const features = toFeatureCollection(data).features.filter((feature) => test(feature.properties));
      return {
        mode: 'all',
        table: toTable(features.slice(0, maxFeatures), { truncated: features.length > maxFeatures }),
      };
    }
    case 'wfs': {
      if (source.type !== 'wms') break;
      const response = await httpFetch(wfsGetFeatureUrl(source.url, target.typeName, maxFeatures), {
        signal,
      });
      if (!response.ok) throw new Error(t('errors.httpStatus', { status: response.status }));
      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new Error(t('errors.noWfs'));
      }
      const features = toFeatureCollection(data).features;
      return {
        mode: 'all',
        table: toTable(features.slice(0, maxFeatures), { truncated: features.length > maxFeatures }),
      };
    }
    case 'vector-tiles': {
      const features = vectorTileFeatures(map, target.layer, target.sourceLayer);
      return {
        mode: 'all',
        table: toTable(features.slice(0, maxFeatures), {
          truncated: features.length > maxFeatures,
          partial: true,
        }),
      };
    }
  }
  throw new Error(t('errors.unsupportedSource', { type: source.type }));
}

/** Whether a box overlaps an extent, which may cross the antimeridian. */
export function boxesIntersect(box: BoundingBox, extent: BoundingBox): boolean {
  return splitAtAntimeridian(extent).some(
    ([west, south, east, north]) => box[0] <= east && box[2] >= west && box[1] <= north && box[3] >= south,
  );
}
