import { bbox } from '@turf/bbox';
import type { Feature, FeatureCollection } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';

/** `[west, south, east, north]` in WGS84. */
export type BoundingBox = [number, number, number, number];

/** Bounding box of GeoJSON data, or `null` when it has no coordinates. */
export function boundsOf(data: Feature | FeatureCollection): BoundingBox | null {
  const [west, south, east, north] = bbox(data);
  const box: BoundingBox = [west, south, east, north];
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
