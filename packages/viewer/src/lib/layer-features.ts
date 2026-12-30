import { httpFetch } from '@/core/auth/network';
import type { Layer, ListOption, PopupField, WhereParameter } from '@ignaciofagian/gisbuilder-config';
import { booleanIntersects } from '@turf/boolean-intersects';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { combineWhere } from '@/core/layers/filters';
import {
  arcgisRequest,
  envelopeParams,
  getFeatureLayerInfo,
  queryFeaturesAsGeoJson,
  untilAborted,
  type FieldInfo,
} from './arcgis-rest';
import { boundsOf, splitAtAntimeridian, type BoundingBox } from './geometry';
import { toFeatureCollection } from './geojson';
import { compileWhere } from './sql-where';
import { trimTrailingSlash } from './url';

/*
 * Attribute and spatial queries against the data behind an operational layer,
 * shared by the query and filter widgets. ArcGIS layers are queried on the
 * server; GeoJSON layers are evaluated client side with the SQL subset of
 * `sql-where.ts`.
 */

/** A queryable data set: a layer, or one sub-layer of a map image layer. */
export interface LayerTarget {
  layer: Layer;
  sublayer?: number;
}

export type QueryableSource =
  | { kind: 'arcgis'; url: string; where?: string }
  | { kind: 'geojson'; data: string | Record<string, unknown> };

/** Where the features of a target come from. Throws for layers that cannot be queried. */
export function resolveQueryableSource({ layer, sublayer }: LayerTarget): QueryableSource {
  const { source } = layer;
  switch (source.type) {
    case 'arcgis-feature':
      return { kind: 'arcgis', url: source.url, where: source.where };
    case 'arcgis-map-image': {
      if (sublayer === undefined) throw new Error(`Layer "${layer.id}" needs a sub-layer to be queried`);
      const where = source.layerDefs?.[String(sublayer)];
      return {
        kind: 'arcgis',
        url: `${trimTrailingSlash(source.url)}/${sublayer}`,
        ...(where ? { where } : {}),
      };
    }
    case 'geojson':
      return { kind: 'geojson', data: source.data };
    default:
      throw new Error(`Layers with a "${source.type}" source cannot be queried`);
  }
}

/** Area a query is restricted to: an extent or a drawn polygon (WGS84). */
export type SpatialConstraint = { type: 'extent'; bbox: BoundingBox } | { type: 'polygon'; polygon: Polygon };

export interface FeatureQueryRequest {
  where: string;
  outFields: readonly string[];
  maxFeatures: number;
  spatial?: SpatialConstraint;
  /** Field to sort by, ascending, so a capped result keeps the first features in that order. */
  orderBy?: string;
}

export interface FeatureQueryResult {
  features: Feature[];
  /** Field definitions (ArcGIS layers only). */
  fields?: FieldInfo[];
  /** The feature limit was reached and some features are missing. */
  truncated: boolean;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Sorts features by one attribute, ascending; features without it go last. */
export function sortByField(features: Feature[], field: string): void {
  const value = (feature: Feature): unknown => feature.properties?.[field];
  features.sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null || left === undefined || left === '')
      return right === null || right === undefined || right === '' ? 0 : 1;
    if (right === null || right === undefined || right === '') return -1;
    if (typeof left === 'number' && typeof right === 'number') return left - right;
    return collator.compare(String(left), String(right));
  });
}

const geoJsonCache = new Map<string, Promise<FeatureCollection>>();

/**
 * Features of a GeoJSON source: inline data, or a document fetched once per
 * URL. The shared request is not tied to any caller's signal: one caller
 * giving up must not fail the others waiting on it.
 */
async function geoJsonFeatures(
  data: string | Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Feature[]> {
  if (typeof data !== 'string') return toFeatureCollection(data).features;
  let pending = geoJsonCache.get(data);
  if (!pending) {
    pending = httpFetch(data).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load the data (HTTP ${response.status})`);
      return toFeatureCollection(await response.json());
    });
    pending.catch(() => geoJsonCache.delete(data));
    geoJsonCache.set(data, pending);
  }
  return (await untilAborted(pending, signal)).features;
}

function bboxPolygon(bbox: BoundingBox): MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: splitAtAntimeridian(bbox).map(([west, south, east, north]) => [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ]),
  };
}

function constraintPolygon(spatial: SpatialConstraint): Polygon | MultiPolygon {
  return spatial.type === 'extent' ? bboxPolygon(spatial.bbox) : spatial.polygon;
}

function intersects(feature: Feature, polygon: Polygon | MultiPolygon): boolean {
  if (!feature.geometry) return false;
  try {
    return booleanIntersects(feature, polygon);
  } catch {
    return false;
  }
}

function pickFields(feature: Feature, outFields: readonly string[]): Feature {
  if (outFields.includes('*')) return feature;
  const wanted = new Set(outFields.map((field) => field.toLowerCase()));
  const properties = Object.fromEntries(
    Object.entries(feature.properties ?? {}).filter(([key]) => wanted.has(key.toLowerCase())),
  );
  return { ...feature, properties };
}

/**
 * Runs an attribute (and optional spatial) query. Drawn polygons are sent to
 * ArcGIS as their bounding box and refined client side, which keeps request
 * URLs short for complex (e.g. freehand) shapes.
 */
export async function queryLayerFeatures(
  target: LayerTarget,
  request: FeatureQueryRequest,
  signal?: AbortSignal,
): Promise<FeatureQueryResult> {
  const source = resolveQueryableSource(target);
  const polygon = request.spatial ? constraintPolygon(request.spatial) : null;

  if (source.kind === 'arcgis') {
    const bbox =
      request.spatial?.type === 'extent'
        ? request.spatial.bbox
        : polygon
          ? boundsOf({ type: 'Feature', geometry: polygon, properties: {} })
          : null;
    const [info, result] = await Promise.all([
      getFeatureLayerInfo(source.url, signal),
      queryFeaturesAsGeoJson(
        source.url,
        {
          where: combineWhere(source.where, request.where) ?? '1=1',
          outFields: request.outFields,
          maxFeatures: request.maxFeatures,
          ...(bbox ? { bbox } : {}),
          ...(request.orderBy ? { orderBy: request.orderBy } : {}),
        },
        signal,
      ),
    ]);
    const features =
      request.spatial?.type === 'polygon' && polygon
        ? result.collection.features.filter((feature) => intersects(feature, polygon))
        : result.collection.features;
    return { features, truncated: result.truncated, ...(info.fields ? { fields: info.fields } : {}) };
  }

  const test = compileWhere(request.where);
  const matches: Feature[] = [];
  for (const feature of await geoJsonFeatures(source.data, signal)) {
    if (!test(feature.properties)) continue;
    if (polygon && !intersects(feature, polygon)) continue;
    matches.push(pickFields(feature, request.outFields));
    // Sorting needs every match; otherwise stop once the cap is exceeded.
    if (!request.orderBy && matches.length > request.maxFeatures) break;
  }
  if (request.orderBy) sortByField(matches, request.orderBy);
  const truncated = matches.length > request.maxFeatures;
  return { features: matches.slice(0, request.maxFeatures), truncated };
}

/**
 * Number of features matching `where` (and intersecting `bbox`, WGS84, when
 * given), without fetching them: ArcGIS layers answer with `returnCountOnly`.
 */
export async function countLayerFeatures(
  target: LayerTarget,
  request: { where: string; bbox?: BoundingBox },
  signal?: AbortSignal,
): Promise<number> {
  const source = resolveQueryableSource(target);
  if (source.kind === 'arcgis') {
    const response = await arcgisRequest<{ count?: number }>(
      `${trimTrailingSlash(source.url)}/query`,
      {
        where: combineWhere(source.where, request.where) ?? '1=1',
        returnCountOnly: true,
        ...envelopeParams(request.bbox),
      },
      signal,
    );
    return response.count ?? 0;
  }

  const test = compileWhere(request.where);
  const polygon = request.bbox ? bboxPolygon(request.bbox) : null;
  let count = 0;
  for (const feature of await geoJsonFeatures(source.data, signal)) {
    if (test(feature.properties) && (!polygon || intersects(feature, polygon))) count += 1;
  }
  return count;
}

/** Field definitions of a target (ArcGIS layers), or `undefined` when the source has no schema. */
export async function targetFields(
  target: LayerTarget,
  signal?: AbortSignal,
): Promise<FieldInfo[] | undefined> {
  const source = resolveQueryableSource(target);
  if (source.kind !== 'arcgis') return undefined;
  return (await getFeatureLayerInfo(source.url, signal)).fields;
}

const MAX_UNIQUE_VALUES = 500;

function sortOptions(options: ListOption[]): ListOption[] {
  return options.sort((a, b) =>
    typeof a.value === 'number' && typeof b.value === 'number'
      ? a.value - b.value
      : String(a.label ?? a.value).localeCompare(String(b.label ?? b.value)),
  );
}

/** Coded values of a field's domain (ArcGIS layers). Empty when the field has no coded-value domain. */
export async function domainOptions(
  target: LayerTarget,
  field: string,
  signal?: AbortSignal,
): Promise<ListOption[]> {
  const fields = await targetFields(target, signal);
  const domain = fields?.find((candidate) => candidate.name.toLowerCase() === field.toLowerCase())?.domain;
  if (domain?.type !== 'codedValue') return [];
  return domain.codedValues.map((coded) => ({ value: coded.code, label: coded.name }));
}

/** Distinct values of a field (at most 500), sorted. */
export async function uniqueValueOptions(
  target: LayerTarget,
  field: string,
  signal?: AbortSignal,
): Promise<ListOption[]> {
  const source = resolveQueryableSource(target);
  const values = new Set<string | number>();
  const add = (value: unknown): void => {
    if (typeof value === 'string' || typeof value === 'number') values.add(value);
  };

  if (source.kind === 'arcgis') {
    const response = await arcgisRequest<{ features?: { attributes?: Record<string, unknown> }[] }>(
      `${trimTrailingSlash(source.url)}/query`,
      {
        where: source.where ?? '1=1',
        outFields: field,
        returnDistinctValues: true,
        returnGeometry: false,
        orderByFields: field,
        resultRecordCount: MAX_UNIQUE_VALUES,
      },
      signal,
    );
    for (const feature of response.features ?? []) {
      const attributes = feature.attributes ?? {};
      const key = Object.keys(attributes).find(
        (candidate) => candidate.toLowerCase() === field.toLowerCase(),
      );
      if (key !== undefined) add(attributes[key]);
    }
  } else {
    for (const feature of await geoJsonFeatures(source.data, signal)) {
      add(feature.properties?.[field]);
      if (values.size >= MAX_UNIQUE_VALUES) break;
    }
  }
  return sortOptions([...values].map((value) => ({ value })));
}

const DATE_FIELD_TYPES = new Set([
  'esriFieldTypeDate',
  'esriFieldTypeDateOnly',
  'esriFieldTypeTimestampOffset',
]);
const NUMBER_FIELD_TYPES = new Set([
  'esriFieldTypeOID',
  'esriFieldTypeSmallInteger',
  'esriFieldTypeInteger',
  'esriFieldTypeBigInteger',
  'esriFieldTypeSingle',
  'esriFieldTypeDouble',
]);

/** Popup-style field definitions (labels and value types) from ArcGIS field infos, for formatting. */
export function toDisplayFields(fields: readonly FieldInfo[] | undefined): PopupField[] {
  return (fields ?? []).map((field) => ({
    field: field.name,
    label: field.alias || field.name,
    type: DATE_FIELD_TYPES.has(field.type)
      ? 'date'
      : NUMBER_FIELD_TYPES.has(field.type)
        ? 'number'
        : 'string',
  }));
}

type ListParameter = Extract<WhereParameter, { type: 'list' }>;

/**
 * Loads the choices of `list` parameters for a target, caching them per
 * field and source so reopening a form does not refetch. Coded-value
 * domains fall back to unique values when the field has no domain.
 */
export function createListOptionsLoader(
  target: LayerTarget,
): (parameter: ListParameter) => Promise<ListOption[]> {
  const cache = new Map<string, Promise<ListOption[]>>();
  return (parameter) => {
    if (parameter.source === 'static') return Promise.resolve(parameter.options ?? []);
    const key = `${parameter.source}:${parameter.field}`;
    let pending = cache.get(key);
    if (!pending) {
      pending =
        parameter.source === 'domain'
          ? domainOptions(target, parameter.field).then((options) =>
              options.length > 0 ? options : uniqueValueOptions(target, parameter.field),
            )
          : uniqueValueOptions(target, parameter.field);
      pending.catch(() => cache.delete(key));
      cache.set(key, pending);
    }
    return pending;
  };
}
