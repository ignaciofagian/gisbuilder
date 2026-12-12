import type { Layer, LegendSymbol } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import type { EsriRenderer } from '@/lib/arcgis-rest';
import type { SketchMode } from '@/lib/draw';

/** A preset for new features: what to draw and the attributes to start with. */
export interface FeatureTemplate {
  id: string;
  /** Class or layer title; when missing, the UI shows the translated name of the geometry (`modes.<mode>`). */
  label?: string;
  mode: SketchMode;
  attributes: Record<string, unknown>;
  swatch?: LegendSymbol;
}

export function modeOfEsriGeometry(geometryType: string | undefined): SketchMode | null {
  switch (geometryType) {
    case 'esriGeometryPoint':
      return 'point';
    case 'esriGeometryPolyline':
      return 'linestring';
    case 'esriGeometryPolygon':
      return 'polygon';
    default:
      // Multipoint and envelope layers cannot be sketched with the available tools.
      return null;
  }
}

/** Sketch modes matching the geometries present in GeoJSON features (all of them for empty data). */
export function modesOfFeatures(features: readonly Feature[]): SketchMode[] {
  const modes = new Set<SketchMode>();
  for (const { geometry } of features) {
    if (!geometry) continue;
    if (geometry.type === 'Point' || geometry.type === 'MultiPoint') modes.add('point');
    else if (geometry.type === 'LineString' || geometry.type === 'MultiLineString') modes.add('linestring');
    else if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') modes.add('polygon');
  }
  const ordered: SketchMode[] = ['point', 'linestring', 'polygon'];
  return modes.size === 0 ? ordered : ordered.filter((mode) => modes.has(mode));
}

function esriColor(color: number[] | null | undefined): string | undefined {
  if (!color || color.length < 3) return undefined;
  const [r, g, b, a = 255] = color;
  return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(2)})`;
}

function swatchFor(mode: SketchMode, color: string | undefined): LegendSymbol | undefined {
  if (!color) return undefined;
  switch (mode) {
    case 'point':
      return { type: 'circle', color, radius: 6 };
    case 'linestring':
      return { type: 'line', color, width: 3 };
    case 'polygon':
      return { type: 'fill', color, outlineColor: color, outlineWidth: 1 };
  }
}

/**
 * Templates of an ArcGIS layer: one per unique-value renderer class (with
 * the class value preset), otherwise a single one for its geometry type.
 */
export function esriTemplates(
  mode: SketchMode,
  renderer: EsriRenderer | undefined,
  layerTitle: string,
): FeatureTemplate[] {
  if (renderer?.type === 'uniqueValue' && renderer.field1 && renderer.uniqueValueInfos?.length) {
    const field = renderer.field1;
    return renderer.uniqueValueInfos.map((info, index) => {
      const swatch = swatchFor(mode, esriColor(info.symbol?.color));
      return {
        id: `class-${index}`,
        label: info.label || String(info.value),
        mode,
        attributes: { [field]: info.value },
        ...(swatch ? { swatch } : {}),
      };
    });
  }
  const swatch = swatchFor(mode, esriColor(renderer?.symbol?.color));
  return [{ id: mode, label: layerTitle, mode, attributes: {}, ...(swatch ? { swatch } : {}) }];
}

/** Templates of a GeoJSON layer: one per geometry type, using the layer legend symbol when it matches. */
export function geoJsonTemplates(layer: Layer, features: readonly Feature[]): FeatureTemplate[] {
  const modes = modesOfFeatures(features);
  const legendSymbols = (layer.legend?.items ?? []).map((item) => item.symbol);
  const symbolType: Record<SketchMode, LegendSymbol['type']> = {
    point: 'circle',
    linestring: 'line',
    polygon: 'fill',
  };
  return modes.map((mode) => {
    const swatch = legendSymbols.find((symbol) => symbol.type === symbolType[mode]);
    return {
      id: mode,
      ...(modes.length === 1 ? { label: layer.title } : {}),
      mode,
      attributes: {},
      ...(swatch ? { swatch } : {}),
    };
  });
}
