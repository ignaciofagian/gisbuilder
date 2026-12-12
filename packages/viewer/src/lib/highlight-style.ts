import type { FilterSpecification } from 'maplibre-gl';
import type { OverlayLayerSpecification } from './map-overlay';

const POLYGONS = ['Polygon', 'MultiPolygon'];
const LINES_AND_POLYGONS = ['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'];
const POINTS = ['Point', 'MultiPoint'];

export interface HighlightStyle {
  /** Highlight color (any CSS color MapLibre understands). */
  color: string;
  /** Halo drawn under lines and outlines so the highlight stands out on any background. */
  halo: string;
  fillOpacity?: number;
  /** Stroke width in pixels. */
  width?: number;
  /** Radius of point highlights in pixels. */
  pointRadius?: number;
}

/**
 * Style layers for a `createGeoJsonOverlay` that highlights features of any
 * geometry type (fill + haloed outline for polygons, haloed lines, circles).
 */
export function highlightLayers({
  color,
  halo,
  fillOpacity = 0.2,
  width = 3,
  pointRadius = 8,
}: HighlightStyle): OverlayLayerSpecification[] {
  const geometryIn = (types: readonly string[]): FilterSpecification => [
    'in',
    ['geometry-type'],
    ['literal', [...types]],
  ];
  return [
    {
      id: 'fill',
      type: 'fill',
      filter: geometryIn(POLYGONS),
      paint: { 'fill-color': color, 'fill-opacity': fillOpacity },
    },
    {
      id: 'casing',
      type: 'line',
      filter: geometryIn(LINES_AND_POLYGONS),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': halo, 'line-width': width + 3, 'line-opacity': 0.9 },
    },
    {
      id: 'line',
      type: 'line',
      filter: geometryIn(LINES_AND_POLYGONS),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': color, 'line-width': width },
    },
    {
      id: 'point',
      type: 'circle',
      filter: geometryIn(POINTS),
      paint: {
        'circle-radius': pointRadius,
        'circle-color': color,
        'circle-opacity': 0.35,
        'circle-stroke-color': color,
        'circle-stroke-width': Math.max(2, width - 0.5),
      },
    },
  ];
}
