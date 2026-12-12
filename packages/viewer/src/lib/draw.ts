import {
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  type GeoJSONStoreFeatures,
  type HexColor,
} from 'terra-draw';
import { resolveThemeColor } from './css-color';

/*
 * Shared Terra Draw setup for widgets that sketch on the map (measure, edit),
 * so they look and behave the same.
 */

export type SketchMode = 'point' | 'linestring' | 'polygon';

export interface DrawColors {
  stroke: HexColor;
  halo: HexColor;
}

/** Sketch colors from the current theme (primary on a background-colored halo). */
export function resolveDrawColors(): DrawColors {
  return {
    stroke: resolveThemeColor('--primary', '#2563eb'),
    halo: resolveThemeColor('--background', '#ffffff'),
  };
}

/** Geometry type of the features each mode sketches (other features are guidance points). */
export const SKETCH_GEOMETRY_BY_MODE: Record<SketchMode, 'Point' | 'LineString' | 'Polygon'> = {
  point: 'Point',
  linestring: 'LineString',
  polygon: 'Polygon',
};

/** The user's sketches, without Terra Draw guidance features (vertices, closing points...). */
export function sketchFeatures(snapshot: readonly GeoJSONStoreFeatures[]): GeoJSONStoreFeatures[] {
  return snapshot.filter((feature) => {
    const mode = String(feature.properties.mode) as SketchMode;
    return SKETCH_GEOMETRY_BY_MODE[mode] === feature.geometry.type;
  });
}

export interface SketchModeOptions {
  /** Snap new vertices to existing sketch vertices and lines. */
  snapping?: boolean;
}

/** Point, line and polygon drawing modes styled with the given colors. */
export function createSketchModes(
  { stroke, halo }: DrawColors,
  options: SketchModeOptions = {},
): [TerraDrawPointMode, TerraDrawLineStringMode, TerraDrawPolygonMode] {
  const vertex = {
    closingPointColor: stroke,
    closingPointOutlineColor: halo,
    closingPointWidth: 5,
    closingPointOutlineWidth: 2,
    coordinatePointColor: stroke,
    coordinatePointOutlineColor: halo,
    coordinatePointWidth: 4,
    coordinatePointOutlineWidth: 2,
    snappingPointColor: stroke,
    snappingPointOutlineColor: halo,
    snappingPointWidth: 5,
    snappingPointOutlineWidth: 2,
  } as const;
  const snapping = options.snapping ? { toCoordinate: true, toLine: true } : undefined;
  return [
    new TerraDrawPointMode({
      styles: { pointColor: stroke, pointWidth: 7, pointOutlineColor: halo, pointOutlineWidth: 2.5 },
    }),
    new TerraDrawLineStringMode({
      styles: { lineStringColor: stroke, lineStringWidth: 3, ...vertex },
      showCoordinatePoints: true,
      ...(snapping ? { snapping } : {}),
    }),
    new TerraDrawPolygonMode({
      styles: { fillColor: stroke, fillOpacity: 0.15, outlineColor: stroke, outlineWidth: 2.5, ...vertex },
      showCoordinatePoints: true,
      ...(snapping ? { snapping } : {}),
    }),
  ];
}
