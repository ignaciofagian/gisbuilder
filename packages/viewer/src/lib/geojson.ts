import type { Feature, FeatureCollection, Geometry } from 'geojson';

const GEOMETRY_TYPES = new Set([
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
  'GeometryCollection',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGeometry(value: unknown): value is Geometry {
  return isRecord(value) && typeof value.type === 'string' && GEOMETRY_TYPES.has(value.type);
}

function isFeature(value: unknown): value is Feature {
  return (
    isRecord(value) && value.type === 'Feature' && (value.geometry === null || isGeometry(value.geometry))
  );
}

/**
 * Accepts any GeoJSON object (FeatureCollection, Feature or bare geometry)
 * and returns a FeatureCollection. Throws on anything that is not GeoJSON.
 */
export function toFeatureCollection(value: unknown): FeatureCollection {
  if (isRecord(value) && value.type === 'FeatureCollection' && Array.isArray(value.features)) {
    const features = value.features.filter(isFeature);
    if (features.length !== value.features.length) {
      throw new Error('The FeatureCollection contains invalid features');
    }
    return { type: 'FeatureCollection', features };
  }
  if (isFeature(value)) return { type: 'FeatureCollection', features: [value] };
  if (isGeometry(value)) {
    return { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: value, properties: {} }] };
  }
  throw new Error('The content is not valid GeoJSON');
}

/** Parses GeoJSON text into a FeatureCollection. */
export function parseGeoJson(text: string): FeatureCollection {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON');
  }
  return toFeatureCollection(value);
}
