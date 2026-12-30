import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';

/** `[west, south, east, north]` in WGS84. West is greater than east when the box crosses the antimeridian. */
export type BoundingBox = [number, number, number, number];

/** The box as is, or its two halves when it crosses the antimeridian. */
export function splitAtAntimeridian(box: BoundingBox): BoundingBox[] {
  const [west, south, east, north] = box;
  if (west <= east) return [box];
  return [
    [west, south, 180, north],
    [-180, south, east, north],
  ];
}

/** Bounding box of GeoJSON data, or `null` when it has no coordinates. */
export function boundsOf(data: Feature | FeatureCollection): BoundingBox | null {
  const box: BoundingBox = [Infinity, Infinity, -Infinity, -Infinity];
  const extend = ([x, y]: Position): void => {
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < box[0]) box[0] = x;
    if (y < box[1]) box[1] = y;
    if (x > box[2]) box[2] = x;
    if (y > box[3]) box[3] = y;
  };
  const visit = (geometry: Geometry | null): void => {
    if (!geometry) return;
    switch (geometry.type) {
      case 'Point':
        extend(geometry.coordinates);
        break;
      case 'MultiPoint':
      case 'LineString':
        geometry.coordinates.forEach(extend);
        break;
      case 'MultiLineString':
      case 'Polygon':
        geometry.coordinates.forEach((line) => line.forEach(extend));
        break;
      case 'MultiPolygon':
        geometry.coordinates.forEach((polygon) => polygon.forEach((ring) => ring.forEach(extend)));
        break;
      case 'GeometryCollection':
        geometry.geometries.forEach(visit);
        break;
    }
  };
  const features = data.type === 'FeatureCollection' ? data.features : [data];
  for (const feature of features) visit(feature.geometry);
  return box.every(Number.isFinite) ? box : null;
}

export interface FitOptions {
  /** Zoom used when the box is a single point. */
  pointZoom?: number;
  /** Never zoom closer than this when fitting an area. */
  maxZoom?: number;
  padding?: number;
}

/** Moves the map to show a bounding box, handling single points gracefully. */
export function fitMapToBounds(map: MapLibreMap, box: BoundingBox, options: FitOptions = {}): void {
  const [west, south, east, north] = box;
  const { pointZoom = 15, maxZoom = 17, padding = 48 } = options;
  if (west === east && south === north) {
    map.flyTo({ center: [west, south], zoom: Math.max(map.getZoom(), pointZoom) });
    return;
  }
  map.fitBounds(box, { padding, maxZoom });
}
