import type { DistanceUnit, LngLat } from '@ignaciofagian/gisbuilder-config';
import type { Geometry, Polygon, Position } from 'geojson';
import type { BoundingBox } from '@/lib/geometry';

/*
 * Distances on the sphere for the Near Me widget: unit conversion, the
 * searched circle and the distance from the searched location to a feature.
 */

/** Mean Earth radius in meters (the one turf uses). */
const EARTH_RADIUS = 6_371_008.8;

const METERS_PER_UNIT: Record<DistanceUnit, number> = {
  meters: 1,
  kilometers: 1000,
  feet: 0.3048,
  miles: 1609.344,
};

/** `Intl.NumberFormat` unit of each distance unit. */
const INTL_UNIT: Record<DistanceUnit, string> = {
  meters: 'meter',
  kilometers: 'kilometer',
  feet: 'foot',
  miles: 'mile',
};

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

export function toMeters(value: number, unit: DistanceUnit): number {
  return value * METERS_PER_UNIT[unit];
}

export function fromMeters(meters: number, unit: DistanceUnit): number {
  return meters / METERS_PER_UNIT[unit];
}

/** A distance in meters written in `unit`, e.g. "1.25 km" (two decimals for km and miles, none for m and ft). */
export function formatDistance(meters: number, unit: DistanceUnit, locale: string): string {
  const fine = unit === 'meters' || unit === 'feet';
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: INTL_UNIT[unit],
    unitDisplay: 'short',
    maximumFractionDigits: fine ? 0 : 2,
  }).format(fromMeters(meters, unit));
}

/** Great-circle distance in meters between two `[lng, lat]` positions. */
export function haversineDistance(from: Position, to: Position): number {
  const [lng1 = 0, lat1 = 0] = from;
  const [lng2 = 0, lat2 = 0] = to;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Position reached from `origin` after `meters` towards `bearing` (degrees clockwise from north). */
function destination([lng, lat]: LngLat, meters: number, bearing: number): Position {
  const angular = meters / EARTH_RADIUS;
  const phi1 = toRadians(lat);
  const lambda1 = toRadians(lng);
  const theta = toRadians(bearing);
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(angular) + Math.cos(phi1) * Math.sin(angular) * Math.cos(theta),
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(angular) * Math.cos(phi1),
      Math.cos(angular) - Math.sin(phi1) * Math.sin(phi2),
    );
  return [toDegrees(lambda2), toDegrees(phi2)];
}

/** Polygon approximating the circle of `radius` meters around `center`. */
export function circlePolygon(center: LngLat, radius: number, steps = 64): Polygon {
  const ring = Array.from({ length: steps }, (_, index) =>
    destination(center, radius, (index * 360) / steps),
  );
  return { type: 'Polygon', coordinates: [[...ring, ring[0] ?? center]] };
}

/** Bounding box of the circle of `radius` meters around `center`, clamped to valid latitudes. */
export function circleBounds([lng, lat]: LngLat, radius: number): BoundingBox {
  const dLat = toDegrees(radius / EARTH_RADIUS);
  const cosLat = Math.cos(toRadians(lat));
  const dLng = cosLat > 1e-6 ? Math.min(180, dLat / cosLat) : 180;
  return [
    Math.max(-180, lng - dLng),
    Math.max(-90, lat - dLat),
    Math.min(180, lng + dLng),
    Math.min(90, lat + dLat),
  ];
}

export interface NearestPoint {
  /** Distance in meters; 0 when the location is inside a polygon or on the geometry. */
  distance: number;
  /** Closest position of the geometry to the location (the location itself when inside). */
  position: Position;
}

type Planar = [number, number];

/**
 * Projects positions to meters on a plane tangent at the location
 * (equirectangular). Accurate to well under 1% within a few hundred
 * kilometers, which covers any reasonable search distance.
 */
function localProjection([lng0, lat0]: LngLat) {
  const cosLat = Math.cos(toRadians(lat0));
  const wrap = (dLng: number): number => ((((dLng + 180) % 360) + 360) % 360) - 180;
  return {
    project: ([lng = 0, lat = 0]: Position): Planar => [
      toRadians(wrap(lng - lng0)) * EARTH_RADIUS * cosLat,
      toRadians(lat - lat0) * EARTH_RADIUS,
    ],
    unproject: ([x, y]: Planar): Position => [
      lng0 + toDegrees(x / (EARTH_RADIUS * (cosLat || 1e-12))),
      lat0 + toDegrees(y / EARTH_RADIUS),
    ],
  };
}

/** Closest point to the origin of segment a-b (planar). */
function closestOnSegment(a: Planar, b: Planar): Planar {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / lengthSquared));
  return [a[0] + t * dx, a[1] + t * dy];
}

/** Even-odd test of the origin against a ring (planar). */
function ringContainsOrigin(ring: readonly Planar[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > 0 !== yj > 0 && 0 < ((xj - xi) * -yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Planar vertices and paths of a geometry, and whether the origin lies inside one of its polygons. */
function flatten(
  geometry: Geometry,
  project: (position: Position) => Planar,
): { vertices: Planar[]; paths: Planar[][]; inside: boolean } {
  const result = { vertices: [] as Planar[], paths: [] as Planar[][], inside: false };
  const addPolygon = (rings: Position[][]): void => {
    const projected = rings.map((ring) => ring.map(project));
    result.paths.push(...projected);
    const [outer, ...holes] = projected;
    if (outer && ringContainsOrigin(outer) && !holes.some(ringContainsOrigin)) result.inside = true;
  };
  switch (geometry.type) {
    case 'Point':
      result.vertices.push(project(geometry.coordinates));
      break;
    case 'MultiPoint':
      result.vertices.push(...geometry.coordinates.map(project));
      break;
    case 'LineString':
      result.paths.push(geometry.coordinates.map(project));
      break;
    case 'MultiLineString':
      result.paths.push(...geometry.coordinates.map((line) => line.map(project)));
      break;
    case 'Polygon':
      addPolygon(geometry.coordinates);
      break;
    case 'MultiPolygon':
      geometry.coordinates.forEach(addPolygon);
      break;
    case 'GeometryCollection':
      for (const part of geometry.geometries) {
        const flat = flatten(part, project);
        result.vertices.push(...flat.vertices);
        result.paths.push(...flat.paths);
        result.inside ||= flat.inside;
      }
      break;
  }
  return result;
}

/**
 * Distance from `location` to the closest part of a geometry, and that
 * closest position. Points use the great-circle distance; lines and polygons
 * are measured on a plane tangent at the location. `null` for empty geometries.
 */
export function nearestPoint(location: LngLat, geometry: Geometry): NearestPoint | null {
  if (geometry.type === 'Point') {
    return { distance: haversineDistance(location, geometry.coordinates), position: geometry.coordinates };
  }
  if (geometry.type === 'MultiPoint') {
    return geometry.coordinates.reduce<NearestPoint | null>((closest, position) => {
      const distance = haversineDistance(location, position);
      return closest && closest.distance <= distance ? closest : { distance, position };
    }, null);
  }
  const { project, unproject } = localProjection(location);
  const { vertices, paths, inside } = flatten(geometry, project);
  if (inside) return { distance: 0, position: [...location] };

  const candidates: Planar[] = [...vertices];
  for (const path of paths) {
    if (path.length === 1 && path[0]) candidates.push(path[0]);
    for (let index = 1; index < path.length; index++)
      candidates.push(closestOnSegment(path[index - 1]!, path[index]!));
  }
  let best: { point: Planar; distance: number } | null = null;
  for (const point of candidates) {
    const distance = Math.hypot(point[0], point[1]);
    if (!best || distance < best.distance) best = { point, distance };
  }
  return best ? { distance: best.distance, position: unproject(best.point) } : null;
}

/** OpenStreetMap directions from one position to another. */
export function directionsUrl(from: Position, to: Position): string {
  const point = ([lng = 0, lat = 0]: Position): string => `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return `https://www.openstreetmap.org/directions?route=${point(from)};${point(to)}`;
}
