import type { Position } from 'geojson';

/** Mean Earth radius in meters, the value turf and most web maps use for spherical measurements. */
export const EARTH_RADIUS = 6371008.8;

const RADIANS = Math.PI / 180;

/** Great-circle distance between two positions in meters (haversine). */
export function distance([lng1 = 0, lat1 = 0]: Position, [lng2 = 0, lat2 = 0]: Position): number {
  const dLat = (lat2 - lat1) * RADIANS;
  const dLng = (lng2 - lng1) * RADIANS;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RADIANS) * Math.cos(lat2 * RADIANS) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Length of a path along the great circles between its vertices, in meters. */
export function pathLength(path: readonly Position[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += distance(path[i - 1]!, path[i]!);
  return total;
}

/**
 * Area enclosed by a closed ring on the sphere, in square meters, whatever its
 * winding. Uses the formula in "Some Algorithms for Polygons on a Sphere"
 * (Chamberlain and Duquette, JPL, 2007), like turf and OpenLayers.
 */
export function ringArea(ring: readonly Position[]): number {
  const count = ring.length - 1;
  if (count <= 2) return 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const lower = ring[i]!;
    const middle = ring[(i + 1) % count]!;
    const upper = ring[(i + 2) % count]!;
    total += ((upper[0] ?? 0) - (lower[0] ?? 0)) * RADIANS * Math.sin((middle[1] ?? 0) * RADIANS);
  }
  return Math.abs((total * EARTH_RADIUS * EARTH_RADIUS) / 2);
}

/** Area of a polygon: its outer ring minus its holes, in square meters. */
export function polygonArea(rings: readonly (readonly Position[])[]): number {
  const [outer, ...holes] = rings;
  if (!outer) return 0;
  return holes.reduce((total, hole) => total - ringArea(hole), ringArea(outer));
}
