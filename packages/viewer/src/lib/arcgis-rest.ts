import { httpFetch } from '@/core/auth/network';
import type { FeatureCollection } from 'geojson';
import { splitAtAntimeridian, type BoundingBox } from './geometry';
import { trimTrailingSlash, withQuery } from './url';

/**
 * Query parameters that limit an ArcGIS query to the features intersecting a
 * WGS84 bounding box `[west, south, east, north]`, or none for a box wider
 * than 180 degrees of longitude. Some servers (seen on ArcGIS Server services
 * in Web Mercator) take such an envelope the short way around the globe and
 * match only what lies outside it; a view that wide shows nearly the whole
 * world, so the box is dropped instead. A box crossing the antimeridian is
 * sent as a polygon with one ring per side: servers disagree on envelopes that
 * go past 180 degrees.
 */
export function envelopeParams(bbox: BoundingBox | null | undefined): Record<string, string | number> {
  if (!bbox) return {};
  const [west, south, east, north] = bbox;
  const crosses = west > east;
  if (east - west + (crosses ? 360 : 0) > 180) return {};
  if (crosses) {
    const rings = splitAtAntimeridian(bbox).map(([w, s, e, n]) => [
      [w, s],
      [w, n],
      [e, n],
      [e, s],
      [w, s],
    ]);
    return {
      geometry: JSON.stringify({ rings }),
      geometryType: 'esriGeometryPolygon',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
    };
  }
  return {
    geometry: [west, south, east, north].join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: 4326,
    spatialRel: 'esriSpatialRelIntersects',
  };
}

export class ArcGisRequestError extends Error {
  readonly code: number | undefined;

  constructor(message: string, code?: number) {
    super(message);
    this.name = 'ArcGisRequestError';
    this.code = code;
  }
}

type QueryParams = Record<string, string | number | boolean | undefined>;

function throwIfError<T>(
  url: string,
  body: T | { error: { message?: string; code?: number; details?: string[] } },
): T {
  if (body && typeof body === 'object' && 'error' in body && body.error) {
    const details = body.error.details?.filter(Boolean).join(' ');
    const message = body.error.message ?? `Request to ${url} failed`;
    throw new ArcGisRequestError(details ? `${message} ${details}` : message, body.error.code);
  }
  return body as T;
}

/**
 * Performs a GET request against an ArcGIS REST endpoint. ArcGIS reports most
 * errors with HTTP 200 and an `{ error }` body, so both cases are handled.
 */
export async function arcgisRequest<T>(url: string, params: QueryParams, signal?: AbortSignal): Promise<T> {
  const response = await httpFetch(withQuery(url, { f: 'json', ...params }), { signal });
  if (!response.ok) {
    throw new ArcGisRequestError(`Request to ${url} failed with HTTP ${response.status}`, response.status);
  }
  return throwIfError<T>(url, await response.json());
}

/**
 * Performs a form-encoded POST request (used by write operations such as
 * `applyEdits`, whose payloads are too large for a query string). Query
 * parameters already present in `url` (e.g. a token) are kept, as for GET.
 */
export async function arcgisPost<T>(url: string, params: QueryParams, signal?: AbortSignal): Promise<T> {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries({ f: 'json', ...params })) {
    if (value !== undefined) body.set(key, String(value));
  }
  const response = await httpFetch(url, { method: 'POST', body, signal });
  if (!response.ok) {
    throw new ArcGisRequestError(`Request to ${url} failed with HTTP ${response.status}`, response.status);
  }
  return throwIfError<T>(url, await response.json());
}

export type FieldDomain =
  | { type: 'codedValue'; name?: string; codedValues: { name: string; code: string | number }[] }
  | { type: 'range'; name?: string; range: [number, number] };

export interface FieldInfo {
  name: string;
  alias?: string;
  /** e.g. `esriFieldTypeString`, `esriFieldTypeDate`. */
  type: string;
  length?: number;
  nullable?: boolean;
  editable?: boolean;
  domain?: FieldDomain | null;
  defaultValue?: unknown;
}

/** Subset of the Esri renderer JSON used to derive feature templates. */
export interface EsriRenderer {
  type: string;
  field1?: string;
  symbol?: { color?: number[] | null };
  uniqueValueInfos?: { value: string | number; label?: string; symbol?: { color?: number[] | null } }[];
}

export interface FeatureLayerInfo {
  name?: string;
  /** `Feature Layer`, `Table`, `Raster Layer`, `Group Layer`... */
  type?: string;
  geometryType?: string;
  copyrightText?: string;
  /** Comma separated operations, e.g. `Query,Create,Update,Delete,Editing`. */
  capabilities?: string;
  objectIdField?: string;
  fields?: FieldInfo[];
  drawingInfo?: { renderer?: EsriRenderer; transparency?: number };
  /** Visible scale range, as 1:n denominators (0 means no limit). */
  minScale?: number;
  maxScale?: number;
  maxRecordCount?: number;
  advancedQueryCapabilities?: { supportsPagination?: boolean; supportsOrderBy?: boolean };
}

/**
 * Extent of the features matching `where`, in WGS84 as `[west, south, east, north]`.
 * Returns `null` when the layer is empty or the server cannot compute it.
 */
export async function queryExtent(
  url: string,
  where: string,
  signal?: AbortSignal,
): Promise<[number, number, number, number] | null> {
  const response = await arcgisRequest<{
    extent?: { xmin?: number; ymin?: number; xmax?: number; ymax?: number } | null;
  }>(`${trimTrailingSlash(url)}/query`, { where, returnExtentOnly: true, outSR: 4326 }, signal);
  const extent = response.extent;
  if (!extent) return null;
  const values = [extent.xmin, extent.ymin, extent.xmax, extent.ymax];
  if (!values.every((value): value is number => typeof value === 'number' && Number.isFinite(value)))
    return null;
  return values as [number, number, number, number];
}

const layerInfoCache = new Map<string, Promise<FeatureLayerInfo>>();

/** Settles with `promise`, or rejects with an AbortError as soon as `signal` aborts. */
export function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

/**
 * Service info of a feature layer, fetched once per URL and shared. The
 * shared request is not tied to any caller's signal: one caller giving up
 * must not fail the others (or the next load) waiting on it.
 */
export function getFeatureLayerInfo(url: string, signal?: AbortSignal): Promise<FeatureLayerInfo> {
  const key = trimTrailingSlash(url);
  let pending = layerInfoCache.get(key);
  if (!pending) {
    pending = arcgisRequest<FeatureLayerInfo>(key, {});
    pending.catch(() => layerInfoCache.delete(key));
    layerInfoCache.set(key, pending);
  }
  return untilAborted(pending, signal);
}

export interface FeatureQuery {
  where: string;
  outFields: readonly string[];
  bbox?: BoundingBox;
  maxFeatures: number;
  returnGeometry?: boolean;
  /**
   * Generalization tolerance in degrees. Only applied to lines and polygons:
   * full-resolution boundaries can weigh hundreds of megabytes.
   */
  maxAllowableOffset?: number;
  /** Field to sort by, ascending; ignored by services that cannot sort. */
  orderBy?: string;
}

const GENERALIZABLE_GEOMETRIES = new Set(['esriGeometryPolyline', 'esriGeometryPolygon']);

/**
 * Queries a feature layer as GeoJSON (WGS84), following pagination until all
 * matching features (up to `maxFeatures`) have been fetched.
 */
export async function queryFeaturesAsGeoJson(
  url: string,
  query: FeatureQuery,
  signal?: AbortSignal,
): Promise<{
  collection: FeatureCollection;
  truncated: boolean;
  /** Tolerance the geometry was generalized with; absent when it is at full resolution. */
  generalizedBy?: number;
}> {
  const layerUrl = trimTrailingSlash(url);
  const info = await getFeatureLayerInfo(layerUrl, signal);
  const generalizedBy =
    query.maxAllowableOffset !== undefined && GENERALIZABLE_GEOMETRIES.has(info.geometryType ?? '')
      ? query.maxAllowableOffset
      : undefined;
  const pageSize = Math.min(info.maxRecordCount ?? 1000, query.maxFeatures);
  const paginate = info.advancedQueryCapabilities?.supportsPagination === true;
  const orderBy = info.advancedQueryCapabilities?.supportsOrderBy === true ? query.orderBy : undefined;

  const features: FeatureCollection['features'] = [];
  let truncated: boolean;
  let offset = 0;

  for (;;) {
    const page = await arcgisRequest<
      FeatureCollection & {
        exceededTransferLimit?: boolean;
        properties?: { exceededTransferLimit?: boolean };
      }
    >(
      `${layerUrl}/query`,
      {
        f: 'geojson',
        where: query.where,
        outFields: query.outFields.join(','),
        returnGeometry: query.returnGeometry ?? true,
        outSR: 4326,
        ...envelopeParams(query.bbox),
        ...(generalizedBy !== undefined ? { maxAllowableOffset: generalizedBy } : {}),
        ...(orderBy ? { orderByFields: orderBy } : {}),
        ...(paginate ? { resultOffset: offset, resultRecordCount: pageSize } : {}),
      },
      signal,
    );

    features.push(...(page.features ?? []));
    const exceeded = page.exceededTransferLimit === true || page.properties?.exceededTransferLimit === true;
    const pageFull = (page.features?.length ?? 0) >= pageSize;

    if (features.length >= query.maxFeatures) {
      truncated = exceeded || pageFull;
      features.length = query.maxFeatures;
      break;
    }
    if (!paginate || !(exceeded || pageFull) || (page.features?.length ?? 0) === 0) {
      truncated = !paginate && exceeded;
      break;
    }
    offset += page.features.length;
  }

  return {
    collection: { type: 'FeatureCollection', features },
    truncated,
    ...(generalizedBy !== undefined ? { generalizedBy } : {}),
  };
}
