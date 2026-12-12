import type { DrawStyle, DrawTool } from '@ignaciofagian/gisbuilder-config';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { GeoJSONStoreFeatures } from 'terra-draw';

/*
 * Drawn shapes as GeoJSON: Terra Draw mode names, the style properties every
 * shape carries, and conversion to and from exported GeoJSON files.
 */

/** Terra Draw mode that draws each tool. */
export const MODE_BY_TOOL: Record<DrawTool, string> = {
  point: 'point',
  line: 'linestring',
  polygon: 'polygon',
  rectangle: 'rectangle',
  circle: 'circle',
  freehand: 'freehand',
  text: 'text',
};

export const DRAW_MODES = new Set(Object.values(MODE_BY_TOOL));

/** Properties stored on each drawn feature (besides Terra Draw's `mode`). */
export interface ShapeProperties extends DrawStyle {
  /** Label of `text` features. */
  text?: string;
}

/** Whether a Terra Draw snapshot feature is a drawn shape (not a guidance point). */
export function isDrawnShape(feature: GeoJSONStoreFeatures): boolean {
  const mode = feature.properties.mode;
  if (typeof mode !== 'string' || !DRAW_MODES.has(mode)) return false;
  const pointMode = mode === 'point' || mode === 'text';
  return pointMode ? feature.geometry.type === 'Point' : feature.geometry.type !== 'Point';
}

/** Reads the style of a drawn feature, falling back to `fallback` for missing values. */
export function shapeStyle(properties: Readonly<Record<string, unknown>>, fallback: DrawStyle): DrawStyle {
  const number = (key: 'width' | 'fillOpacity' | 'markerSize' | 'textSize', value: number): number => {
    const candidate = properties[key];
    return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : value;
  };
  const color = properties.color;
  return {
    color: typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : fallback.color,
    width: number('width', fallback.width),
    fillOpacity: number('fillOpacity', fallback.fillOpacity),
    markerSize: number('markerSize', fallback.markerSize),
    textSize: number('textSize', fallback.textSize),
  };
}

/** Drawn shapes as a plain GeoJSON FeatureCollection (mode, style and text only). */
export function toExportCollection(
  features: readonly GeoJSONStoreFeatures[],
  fallback: DrawStyle,
): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: features.filter(isDrawnShape).map((feature): Feature => {
      const { mode, text } = feature.properties;
      return {
        type: 'Feature',
        geometry: feature.geometry as Geometry,
        properties: {
          mode,
          ...shapeStyle(feature.properties, fallback),
          ...(typeof text === 'string' ? { text } : {}),
        },
      };
    }),
  };
}

const COORDINATE_PRECISION = 9;

function round(value: unknown): unknown {
  if (typeof value === 'number') return Number(value.toFixed(COORDINATE_PRECISION));
  return Array.isArray(value) ? value.map(round) : value;
}

/** Splits multi-part geometries, since every drawn shape is a single geometry. */
function singleParts(geometry: Geometry): Geometry[] {
  switch (geometry.type) {
    case 'MultiPoint':
      return geometry.coordinates.map((coordinates) => ({ type: 'Point', coordinates }));
    case 'MultiLineString':
      return geometry.coordinates.map((coordinates) => ({ type: 'LineString', coordinates }));
    case 'MultiPolygon':
      return geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
    case 'GeometryCollection':
      return geometry.geometries.flatMap(singleParts);
    default:
      return [geometry];
  }
}

const MODE_BY_GEOMETRY: Partial<Record<Geometry['type'], string>> = {
  Point: 'point',
  LineString: 'linestring',
  Polygon: 'polygon',
};

/** Modes that draw each geometry type, to validate an imported `mode`. */
const GEOMETRY_BY_MODE: Record<string, Geometry['type']> = {
  point: 'Point',
  text: 'Point',
  linestring: 'LineString',
  polygon: 'Polygon',
  rectangle: 'Polygon',
  circle: 'Polygon',
  freehand: 'Polygon',
};

/**
 * Turns any GeoJSON features into Terra Draw features: single geometries,
 * a known `mode` (kept when it matches the geometry, derived otherwise),
 * a complete style and no ids (Terra Draw assigns them).
 */
export function toDrawFeatures(
  collection: FeatureCollection,
  fallback: DrawStyle,
  defaultText: string,
): GeoJSONStoreFeatures[] {
  return collection.features.flatMap((feature) => {
    if (!feature.geometry) return [];
    const properties = feature.properties ?? {};
    return singleParts(feature.geometry).flatMap((geometry): GeoJSONStoreFeatures[] => {
      const requested = typeof properties.mode === 'string' ? properties.mode : undefined;
      const mode =
        requested && GEOMETRY_BY_MODE[requested] === geometry.type
          ? requested
          : MODE_BY_GEOMETRY[geometry.type];
      if (!mode) return [];
      const text =
        typeof properties.text === 'string' ? properties.text : mode === 'text' ? defaultText : undefined;
      return [
        {
          type: 'Feature',
          geometry: {
            ...geometry,
            coordinates: round((geometry as { coordinates: unknown }).coordinates),
          } as GeoJSONStoreFeatures['geometry'],
          properties: { mode, ...shapeStyle(properties, fallback), ...(text !== undefined ? { text } : {}) },
        },
      ];
    });
  });
}
