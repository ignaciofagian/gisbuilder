import type { Feature, FeatureCollection, Point, Polygon, Position } from 'geojson';

/*
 * MapLibre labels a polygon once per part and once per tile it spans, so a
 * country with islands shows its label many times. Labeling a single point
 * per feature, inside its largest part, shows each label once, as ArcGIS does.
 */

type Ring = readonly Position[];

/** Signed area of a ring (shoelace formula), in squared degrees. */
function ringArea(ring: Ring): number {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j]![0]! * ring[i]![1]! - ring[i]![0]! * ring[j]![1]!;
  }
  return area / 2;
}

/** Whether a point is inside a polygon (outer ring minus holes), by ray casting. */
export function insidePolygon([x, y]: Position, rings: readonly Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi! > y! !== yj! > y! && x! < ((xj! - xi!) * (y! - yi!)) / (yj! - yi!) + xi!) inside = !inside;
    }
  }
  return inside;
}

/** Area-weighted centroid of a ring. */
function ringCentroid(ring: Ring): Position {
  const area = ringArea(ring);
  if (area === 0) return ring[0] ?? [0, 0];
  let x = 0;
  let y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    const cross = xj! * yi! - xi! * yj!;
    x += (xj! + xi!) * cross;
    y += (yj! + yi!) * cross;
  }
  return [x / (6 * area), y / (6 * area)];
}

/** Midpoint of the widest stretch of the polygon along the horizontal line `y`. */
function widestCrossing(rings: readonly Ring[], y: number): Position | null {
  const crossings: number[] = [];
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi! > y !== yj! > y) crossings.push(xi! + ((y - yi!) * (xj! - xi!)) / (yj! - yi!));
    }
  }
  crossings.sort((a, b) => a - b);
  let best: Position | null = null;
  let width = 0;
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const span = crossings[i + 1]! - crossings[i]!;
    if (span > width) {
      width = span;
      best = [(crossings[i]! + crossings[i + 1]!) / 2, y];
    }
  }
  return best;
}

/** A point inside the polygon: its centroid when inside, else the middle of its widest stretch. */
export function pointInside(rings: readonly Ring[]): Position | null {
  const outer = rings[0];
  if (!outer || outer.length < 3) return null;
  const centroid = ringCentroid(outer);
  if (insidePolygon(centroid, rings)) return centroid;
  return widestCrossing(rings, centroid[1]!) ?? outer[0]!;
}

/** The polygon of a (multi)polygon with the largest area. */
function largestPart(geometry: Feature['geometry']): Polygon['coordinates'] | null {
  if (geometry?.type === 'Polygon') return geometry.coordinates;
  if (geometry?.type !== 'MultiPolygon') return null;
  let largest: Polygon['coordinates'] | null = null;
  let largestArea = -1;
  for (const polygon of geometry.coordinates) {
    const area = Math.abs(ringArea(polygon[0] ?? []));
    if (area > largestArea) {
      largestArea = area;
      largest = polygon;
    }
  }
  return largest;
}

/**
 * The features to label: polygons become one point inside their largest
 * part; points and lines are kept as they are.
 */
export function labelPoints(collection: FeatureCollection): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: collection.features.flatMap((feature): Feature[] => {
      const polygon = largestPart(feature.geometry);
      if (!polygon) return [feature];
      const position = pointInside(polygon);
      if (!position) return [];
      const geometry: Point = { type: 'Point', coordinates: position };
      return [{ ...feature, geometry }];
    }),
  };
}
