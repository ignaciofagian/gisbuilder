import { area } from '@turf/area';
import { length } from '@turf/length';
import type { Geometry, LineString, Polygon, Position } from 'geojson';

export type LngLatTuple = [number, number];

export type Measurement =
  | { tool: 'distance'; meters: number; segments: number; anchor: LngLatTuple }
  | { tool: 'area'; squareMeters: number; perimeterMeters: number; anchor: LngLatTuple }
  | { tool: 'location'; lngLat: LngLatTuple; anchor: LngLatTuple };

function toTuple(position: Position | undefined): LngLatTuple | null {
  if (!position) return null;
  const [lng, lat] = position;
  return lng === undefined || lat === undefined ? null : [lng, lat];
}

/** Average of the ring vertices: a stable label anchor that follows the shape while drawing. */
function ringCenter(ring: readonly Position[]): LngLatTuple | null {
  const vertices = ring.length > 1 ? ring.slice(0, -1) : ring;
  if (vertices.length === 0) return null;
  let lng = 0;
  let lat = 0;
  for (const [x = 0, y = 0] of vertices) {
    lng += x;
    lat += y;
  }
  return [lng / vertices.length, lat / vertices.length];
}

function measureLine(geometry: LineString): Measurement | null {
  const anchor = toTuple(geometry.coordinates.at(-1));
  if (!anchor || geometry.coordinates.length < 2) return null;
  return {
    tool: 'distance',
    meters: length({ type: 'Feature', geometry, properties: {} }, { units: 'meters' }),
    segments: geometry.coordinates.length - 1,
    anchor,
  };
}

function measurePolygon(geometry: Polygon): Measurement | null {
  const ring = geometry.coordinates[0];
  const anchor = ring ? ringCenter(ring) : null;
  if (!ring || !anchor || ring.length < 4) return null;
  return {
    tool: 'area',
    squareMeters: area({ type: 'Feature', geometry, properties: {} }),
    perimeterMeters: length(
      { type: 'Feature', geometry: { type: 'LineString', coordinates: ring }, properties: {} },
      { units: 'meters' },
    ),
    anchor,
  };
}

/** Geodesic measurement of a sketched geometry. `null` while there is not enough to measure. */
export function measureGeometry(geometry: Geometry): Measurement | null {
  switch (geometry.type) {
    case 'LineString':
      return measureLine(geometry);
    case 'Polygon':
      return measurePolygon(geometry);
    case 'Point': {
      const lngLat = toTuple(geometry.coordinates);
      return lngLat ? { tool: 'location', lngLat, anchor: lngLat } : null;
    }
    default:
      return null;
  }
}
