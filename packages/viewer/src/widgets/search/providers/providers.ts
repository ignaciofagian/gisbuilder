import { httpFetch } from '@/core/auth/network';
import type { AppConfig, Bounds, SearchSource } from '@ignaciofagian/gisbuilder-config';
import type { Geometry, Position } from 'geojson';
import type { Translate } from '@/core/i18n';
import {
  arcgisRequest,
  getFeatureLayerInfo,
  queryFeaturesAsGeoJson,
  type FieldInfo,
} from '@/lib/arcgis-rest';
import { trimTrailingSlash, withQuery } from '@/lib/url';
import { escapeLike } from '@/lib/where-template';
import type { SearchProvider, SearchResult } from './types';

interface GeocodeCandidate {
  address: string;
  location: { x: number; y: number };
  extent?: { xmin: number; ymin: number; xmax: number; ymax: number };
}

function arcgisGeocoder(
  source: Extract<SearchSource, { type: 'arcgis-geocoder' }>,
  t: Translate,
): SearchProvider {
  return {
    title: source.title || t('addresses'),
    placeholder: source.placeholder,
    async search({ text, signal, mapBounds }) {
      const [xmin, ymin, xmax, ymax] = mapBounds;
      const response = await arcgisRequest<{ candidates?: GeocodeCandidate[] }>(
        `${trimTrailingSlash(source.url)}/findAddressCandidates`,
        {
          SingleLine: text,
          outSR: 4326,
          maxLocations: source.maxResults,
          countryCode: source.countryCode,
          ...(source.searchInMapExtent
            ? { searchExtent: JSON.stringify({ xmin, ymin, xmax, ymax, spatialReference: { wkid: 4326 } }) }
            : {}),
        },
        signal,
      );
      return (response.candidates ?? []).map((candidate, index) => ({
        id: `${index}:${candidate.address}`,
        label: candidate.address,
        center: [candidate.location.x, candidate.location.y],
        ...(source.zoom !== undefined ? { zoom: source.zoom } : {}),
        ...(candidate.extent
          ? {
              bounds: [
                candidate.extent.xmin,
                candidate.extent.ymin,
                candidate.extent.xmax,
                candidate.extent.ymax,
              ],
            }
          : {}),
      }));
    },
  };
}

interface NominatimPlace {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  boundingbox?: [string, string, string, string];
}

function nominatim(source: Extract<SearchSource, { type: 'nominatim' }>, t: Translate): SearchProvider {
  return {
    title: source.title || t('places'),
    placeholder: source.placeholder,
    async search({ text, signal, mapBounds }) {
      const [west, south, east, north] = mapBounds;
      const url = withQuery(`${trimTrailingSlash(source.url)}/search`, {
        q: text,
        format: 'jsonv2',
        limit: source.maxResults,
        countrycodes: source.countryCodes,
        ...(source.searchInMapExtent ? { viewbox: `${west},${north},${east},${south}`, bounded: 1 } : {}),
      });
      const response = await httpFetch(url, { signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(t('errors.nominatimFailed', { status: response.status }));
      const places = (await response.json()) as NominatimPlace[];
      return places.map((place) => {
        const box = place.boundingbox?.map(Number);
        return {
          id: String(place.place_id),
          label: place.display_name,
          center: [Number(place.lon), Number(place.lat)],
          ...(source.zoom !== undefined ? { zoom: source.zoom } : {}),
          // Nominatim boxes are [south, north, west, east].
          ...(box && box.length === 4 ? { bounds: [box[2]!, box[0]!, box[3]!, box[1]!] as Bounds } : {}),
        };
      });
    },
  };
}

function escapeSql(text: string): string {
  return text.replace(/'/g, "''");
}

const TEXT_FIELD_TYPES = new Set(['esriFieldTypeString', 'esriFieldTypeGUID', 'esriFieldTypeGlobalID']);
const NUMERIC_FIELD_TYPES = new Set([
  'esriFieldTypeOID',
  'esriFieldTypeInteger',
  'esriFieldTypeSmallInteger',
  'esriFieldTypeBigInteger',
  'esriFieldTypeDouble',
  'esriFieldTypeSingle',
]);

/**
 * The `where` clause that finds `text` in the search fields: text fields by
 * a case-insensitive "contains" (or equality with `exactMatch`), numeric
 * fields by equality when the text is a number. Fields of other types, or
 * unknown to the service, are skipped. `null` when no field can match.
 */
export function searchWhere(
  text: string,
  searchFields: readonly string[],
  fields: readonly Pick<FieldInfo, 'name' | 'type'>[] | undefined,
  exactMatch: boolean,
): string | null {
  const value = escapeSql(text);
  const number = Number(text);
  const types = new Map(fields?.map((field) => [field.name.toLowerCase(), field.type]));
  const conditions = searchFields.flatMap((name) => {
    // Without the service's field list, every field is searched as text.
    const type = fields ? types.get(name.toLowerCase()) : 'esriFieldTypeString';
    if (type && TEXT_FIELD_TYPES.has(type)) {
      if (exactMatch) return [`${name} = '${value}'`];
      // Typed % and _ are searched as such, not as wildcards.
      const pattern = escapeSql(escapeLike(text));
      const escape = pattern === value ? '' : " ESCAPE '\\'";
      return [`UPPER(${name}) LIKE UPPER('%${pattern}%')${escape}`];
    }
    if (type && NUMERIC_FIELD_TYPES.has(type) && text.trim() !== '' && Number.isFinite(number)) {
      return [`${name} = ${number}`];
    }
    return [];
  });
  return conditions.length > 0 ? `(${conditions.join(' OR ')})` : null;
}

function geometryBounds(geometry: Geometry | null): Bounds | undefined {
  if (!geometry) return undefined;
  const positions: Position[] = [];
  const collect = (value: unknown): void => {
    if (Array.isArray(value) && typeof value[0] === 'number') positions.push(value as Position);
    else if (Array.isArray(value)) value.forEach(collect);
  };
  if (geometry.type === 'GeometryCollection')
    geometry.geometries.forEach((child) => collect('coordinates' in child ? child.coordinates : []));
  else collect(geometry.coordinates);
  if (positions.length === 0) return undefined;
  const xs = positions.map((position) => position[0]!);
  const ys = positions.map((position) => position[1]!);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function layerSearch(source: Extract<SearchSource, { type: 'layer' }>, config: AppConfig): SearchProvider {
  const layer = source.layerId
    ? config.layers.find((candidate) => candidate.id === source.layerId)
    : undefined;
  const appSource = layer?.source.type === 'arcgis-feature' ? layer.source : undefined;
  const url = appSource?.url ?? source.url;
  if (!url) {
    // Reported in this source's results; the other sources keep working.
    const problem = new Error(
      `Search source "${source.title}" must reference an arcgis-feature layer or a URL`,
    );
    return { title: source.title, placeholder: source.placeholder, search: () => Promise.reject(problem) };
  }
  const baseWhere = appSource?.where ?? '1=1';
  const displayField = source.displayField ?? source.searchFields[0]!;

  return {
    title: source.title,
    placeholder: source.placeholder,
    async search({ text, signal, mapBounds }) {
      // Field types tell text from numeric fields; without them every field is searched as text.
      const info = await getFeatureLayerInfo(url, signal).catch(() => undefined);
      const where = searchWhere(text, source.searchFields, info?.fields, source.exactMatch);
      if (!where) return [];
      const { collection } = await queryFeaturesAsGeoJson(
        url,
        {
          where: `(${baseWhere}) AND ${where}`,
          // Every field, so the popup of the feature found can show them.
          outFields: ['*'],
          maxFeatures: source.maxResults,
          ...(source.searchInMapExtent ? { bbox: mapBounds } : {}),
        },
        signal,
      );
      return collection.features.flatMap((feature, index): SearchResult[] => {
        const bounds = geometryBounds(feature.geometry);
        if (!bounds) return [];
        const properties = feature.properties ?? {};
        return [
          {
            id: String(feature.id ?? index),
            label: String(properties[displayField] ?? ''),
            center: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2],
            bounds,
            ...(source.zoom !== undefined ? { zoom: source.zoom } : {}),
            feature:
              layer && appSource
                ? { layerId: layer.id, properties, ...(layer.popup ? { popup: layer.popup } : {}) }
                : { layerId: '', sourceTitle: source.title, properties },
          },
        ];
      });
    },
  };
}

/** `t` translates the widget's user-facing error messages. */
export function createSearchProvider(source: SearchSource, config: AppConfig, t: Translate): SearchProvider {
  switch (source.type) {
    case 'arcgis-geocoder':
      return arcgisGeocoder(source, t);
    case 'nominatim':
      return nominatim(source, t);
    case 'layer':
      return layerSearch(source, config);
  }
}
