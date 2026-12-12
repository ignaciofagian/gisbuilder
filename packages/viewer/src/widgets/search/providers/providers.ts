import { httpFetch } from '@/core/auth/network';
import type { AppConfig, Bounds, SearchSource } from '@ignaciofagian/gisbuilder-config';
import type { Geometry, Position } from 'geojson';
import type { Translate } from '@/core/i18n';
import { arcgisRequest, queryFeaturesAsGeoJson } from '@/lib/arcgis-rest';
import { trimTrailingSlash, withQuery } from '@/lib/url';
import type { SearchProvider, SearchResult } from './types';

interface GeocodeCandidate {
  address: string;
  location: { x: number; y: number };
  extent?: { xmin: number; ymin: number; xmax: number; ymax: number };
}

function arcgisGeocoder(source: Extract<SearchSource, { type: 'arcgis-geocoder' }>): SearchProvider {
  return {
    title: source.title,
    async search(text, signal) {
      const response = await arcgisRequest<{ candidates?: GeocodeCandidate[] }>(
        `${trimTrailingSlash(source.url)}/findAddressCandidates`,
        { SingleLine: text, outSR: 4326, maxLocations: source.maxResults, countryCode: source.countryCode },
        signal,
      );
      return (response.candidates ?? []).map((candidate, index) => ({
        id: `${index}:${candidate.address}`,
        label: candidate.address,
        center: [candidate.location.x, candidate.location.y],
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
    title: source.title,
    async search(text, signal) {
      const url = withQuery(`${trimTrailingSlash(source.url)}/search`, {
        q: text,
        format: 'jsonv2',
        limit: source.maxResults,
        countrycodes: source.countryCodes,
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
  const layer = config.layers.find((candidate) => candidate.id === source.layerId);
  if (!layer || layer.source.type !== 'arcgis-feature') {
    throw new Error(`Search source "${source.title}" must reference an arcgis-feature layer`);
  }
  const url = layer.source.url;
  const baseWhere = layer.source.where;

  return {
    title: source.title,
    async search(text, signal) {
      const value = escapeSql(text);
      const conditions = source.searchFields.map((field) =>
        source.exactMatch ? `${field} = '${value}'` : `UPPER(${field}) LIKE UPPER('%${value}%')`,
      );
      const { collection } = await queryFeaturesAsGeoJson(
        url,
        {
          where: `(${baseWhere}) AND (${conditions.join(' OR ')})`,
          outFields: [source.displayField],
          maxFeatures: source.maxResults,
        },
        signal,
      );
      return collection.features.flatMap((feature, index): SearchResult[] => {
        const bounds = geometryBounds(feature.geometry);
        if (!bounds) return [];
        return [
          {
            id: String(feature.id ?? index),
            label: String(feature.properties?.[source.displayField] ?? ''),
            center: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2],
            bounds,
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
      return arcgisGeocoder(source);
    case 'nominatim':
      return nominatim(source, t);
    case 'layer':
      return layerSearch(source, config);
  }
}
