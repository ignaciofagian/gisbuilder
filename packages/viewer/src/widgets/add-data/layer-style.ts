import type { LayerInput, LegendItem, StyleLayer } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection, Geometry } from 'geojson';

export type GeometryKind = 'point' | 'line' | 'polygon';

/** Display order of the kinds: polygons at the bottom, points on top. */
const KIND_ORDER: readonly GeometryKind[] = ['polygon', 'line', 'point'];

/**
 * Categorical palette for added data. These are map symbol colors (they end
 * up in MapLibre paint properties and legends), not UI colors, so they do not
 * come from the theme. Picked to stay distinguishable on light and dark basemaps.
 */
export const DATA_PALETTE = [
  '#e4572e',
  '#2e86ab',
  '#3bb273',
  '#7768ae',
  '#f3a712',
  '#d81b60',
  '#00897b',
  '#8d6e63',
] as const;

/** Outline drawn around points and polygons so they stand out from the basemap. */
const HALO_COLOR = '#ffffff';

export function paletteColor(index: number): string {
  const size = DATA_PALETTE.length;
  return DATA_PALETTE[((index % size) + size) % size] ?? DATA_PALETTE[0];
}

function kindOfGeometry(geometry: Geometry, kinds: Set<GeometryKind>): void {
  switch (geometry.type) {
    case 'Point':
    case 'MultiPoint':
      kinds.add('point');
      break;
    case 'LineString':
    case 'MultiLineString':
      kinds.add('line');
      break;
    case 'Polygon':
    case 'MultiPolygon':
      kinds.add('polygon');
      break;
    case 'GeometryCollection':
      geometry.geometries.forEach((child) => kindOfGeometry(child, kinds));
      break;
  }
}

/** Geometry kinds present in a collection, in drawing order. */
export function geometryKinds(collection: FeatureCollection): GeometryKind[] {
  const kinds = new Set<GeometryKind>();
  for (const feature of collection.features) {
    if (feature.geometry) kindOfGeometry(feature.geometry, kinds);
  }
  return KIND_ORDER.filter((kind) => kinds.has(kind));
}

/** Maps an ArcGIS `geometryType` to a geometry kind. */
export function kindOfEsriGeometry(geometryType: string | undefined): GeometryKind | null {
  switch (geometryType) {
    case 'esriGeometryPoint':
    case 'esriGeometryMultipoint':
      return 'point';
    case 'esriGeometryPolyline':
      return 'line';
    case 'esriGeometryPolygon':
    case 'esriGeometryEnvelope':
      return 'polygon';
    default:
      return null;
  }
}

const GEOMETRY_FILTERS: Record<GeometryKind, unknown> = {
  point: ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]],
  line: ['in', ['geometry-type'], ['literal', ['LineString', 'MultiLineString']]],
  polygon: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
};

/** Default MapLibre style layers for the given kinds, filtered by geometry type so mixed data works. */
export function defaultStyleLayers(kinds: readonly GeometryKind[], color: string): StyleLayer[] {
  return KIND_ORDER.filter((kind) => kinds.includes(kind)).flatMap((kind): StyleLayer[] => {
    const filter = GEOMETRY_FILTERS[kind];
    switch (kind) {
      case 'polygon':
        return [
          { id: 'fill', type: 'fill', filter, paint: { 'fill-color': color, 'fill-opacity': 0.3 } },
          { id: 'outline', type: 'line', filter, paint: { 'line-color': color, 'line-width': 1.5 } },
        ];
      case 'line':
        return [
          {
            id: 'line',
            type: 'line',
            filter,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': color, 'line-width': 2.5 },
          },
        ];
      case 'point':
        return [
          {
            id: 'point',
            type: 'circle',
            filter,
            paint: {
              'circle-color': color,
              'circle-radius': 5.5,
              'circle-stroke-color': HALO_COLOR,
              'circle-stroke-width': 1.5,
            },
          },
        ];
    }
  });
}

/** Legend labels of each kind, used when a layer mixes several kinds (already translated). */
export type KindLabels = Readonly<Record<GeometryKind, string>>;

/** Legend matching `defaultStyleLayers`. */
export function defaultLegendItems(
  kinds: readonly GeometryKind[],
  color: string,
  title: string,
  kindLabels: KindLabels,
): LegendItem[] {
  const ordered = KIND_ORDER.filter((kind) => kinds.includes(kind)).reverse();
  const label = (kind: GeometryKind): string => (ordered.length === 1 ? title : kindLabels[kind]);
  return ordered.map((kind): LegendItem => {
    switch (kind) {
      case 'point':
        return {
          label: label(kind),
          symbol: { type: 'circle', color, radius: 6, outlineColor: HALO_COLOR, outlineWidth: 1.5 },
        };
      case 'line':
        return { label: label(kind), symbol: { type: 'line', color, width: 2.5 } };
      case 'polygon':
        return {
          label: label(kind),
          symbol: { type: 'fill', color, outlineColor: color, outlineWidth: 1.5 },
        };
    }
  });
}

export interface VectorLayerOptions {
  id: string;
  title: string;
  source: LayerInput['source'];
  kinds: readonly GeometryKind[];
  color: string;
  kindLabels: KindLabels;
  attribution?: string;
}

/** Builds the config of an added layer: default style, legend, and a popup listing every attribute. */
export function buildVectorLayer(options: VectorLayerOptions): LayerInput {
  return {
    id: options.id,
    title: options.title,
    source: options.source,
    style: defaultStyleLayers(options.kinds, options.color),
    legend: { items: defaultLegendItems(options.kinds, options.color, options.title, options.kindLabels) },
    // A popup without fields lists every attribute.
    popup: { fields: [] },
    ...(options.attribution ? { attribution: options.attribution } : {}),
  };
}
