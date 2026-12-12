import type { Feature, FeatureCollection, Point } from 'geojson';

/** Normalized header names (lowercase, alphanumerics only) recognised as coordinates, by priority. */
const LATITUDE_NAMES = [
  'latitude',
  'lat',
  'latdd',
  'latdec',
  'decimallatitude',
  'ycoord',
  'ycoordinate',
  'pointy',
  'y',
];
const LONGITUDE_NAMES = [
  'longitude',
  'lon',
  'lng',
  'long',
  'londd',
  'longdd',
  'londec',
  'decimallongitude',
  'xcoord',
  'xcoordinate',
  'pointx',
  'x',
];

export interface CoordinateColumns {
  latitude: string;
  longitude: string;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findColumn(headers: readonly string[], candidates: readonly string[]): string | undefined {
  const normalized = headers.map((header) => [normalizeHeader(header), header] as const);
  for (const candidate of candidates) {
    const match = normalized.find(([name]) => name === candidate);
    if (match) return match[1];
  }
  return undefined;
}

/** Finds the latitude and longitude columns of a table from its headers. */
export function detectCoordinateColumns(headers: readonly string[]): CoordinateColumns | null {
  const latitude = findColumn(headers, LATITUDE_NAMES);
  const longitude = findColumn(headers, LONGITUDE_NAMES);
  if (!latitude || !longitude || latitude === longitude) return null;
  return { latitude, longitude };
}

/** Parses a coordinate cell, accepting numbers and strings with either decimal separator. */
export function parseCoordinate(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

export interface CsvConversion {
  collection: FeatureCollection<Point>;
  /** Rows without valid coordinates, which were left out. */
  skipped: number;
}

/** Turns table rows into point features, keeping every other column as an attribute. */
export function rowsToPoints(
  rows: readonly Record<string, unknown>[],
  columns: CoordinateColumns,
): CsvConversion {
  const features: Feature<Point>[] = [];
  let skipped = 0;
  for (const row of rows) {
    const lat = parseCoordinate(row[columns.latitude]);
    const lng = parseCoordinate(row[columns.longitude]);
    if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      skipped++;
      continue;
    }
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: { ...row },
    });
  }
  return { collection: { type: 'FeatureCollection', features }, skipped };
}
