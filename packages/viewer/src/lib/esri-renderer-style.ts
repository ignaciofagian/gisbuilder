import type { StyleLayer } from '@ignaciofagian/gisbuilder-config';
import {
  esriColorToCss,
  esriDashArray,
  hatchPatternSvg,
  markerShapeSvg,
  pictureUrl,
  pointsToPixels,
  svgDataUrl,
  type EsriDrawingInfo,
  type EsriRenderer,
  type EsriSymbol,
} from './esri-symbols';

/**
 * Translates an ArcGIS renderer (`drawingInfo`) into MapLibre style layers, so
 * feature layers drawn in the browser look like they do in ArcGIS. Every
 * value or class becomes its own set of style layers with a filter, which
 * keeps per-class dash patterns, icons and fill patterns possible.
 */

/** A picture the style layers refer to by id; add it to the map before drawing. */
export interface RendererImage {
  id: string;
  url: string;
  /** Pixel ratio of the picture (2 for the generated SVG markers, which are drawn at twice their size). */
  pixelRatio?: number;
  /** Displayed width in pixels: the pixel ratio is derived from the decoded picture's width. */
  width?: number;
}

export interface RendererStyle {
  style: StyleLayer[];
  images: RendererImage[];
}

export interface RendererStyleOptions {
  /** Prefix of the image ids, unique per layer. */
  imagePrefix: string;
  /** Layer URL, to resolve relative picture URLs. */
  baseUrl?: string;
}

/** Esri geometry types grouped the way they are drawn. */
export type GeometryKind = 'point' | 'line' | 'polygon';

export function geometryKindOf(esriGeometryType: string | undefined): GeometryKind | null {
  switch (esriGeometryType) {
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

type Expression = unknown[];

interface SymbolClass {
  symbol: EsriSymbol;
  filter?: Expression;
}

const NULL_VALUE = '<Null>';

function uniqueValueKey(renderer: EsriRenderer): Expression | null {
  const fields = [renderer.field1, renderer.field2, renderer.field3].filter(
    (field): field is string => typeof field === 'string' && field.length > 0,
  );
  if (fields.length === 0) return null;
  const parts = fields.map((field) => ['to-string', ['get', field]]);
  if (parts.length === 1) return parts[0]!;
  const delimiter = renderer.fieldDelimiter ?? ',';
  return ['concat', ...parts.flatMap((part, index) => (index === 0 ? [part] : [delimiter, part]))];
}

/** Esri writes missing values as `<Null>`; MapLibre's `to-string` turns null into an empty string. */
function normalizeUniqueValue(value: string | number | null | undefined, renderer: EsriRenderer): string {
  const delimiter = renderer.fieldDelimiter ?? ',';
  return String(value ?? '')
    .split(delimiter)
    .map((part) => (part.trim() === NULL_VALUE ? '' : part))
    .join(delimiter);
}

function classBreakValue(renderer: EsriRenderer): Expression | null {
  if (!renderer.field) return null;
  const value: Expression = ['to-number', ['get', renderer.field]];
  if (renderer.normalizationType === 'esriNormalizeByField' && renderer.normalizationField) {
    return ['/', value, ['to-number', ['get', renderer.normalizationField], 1]];
  }
  if (renderer.normalizationType === 'esriNormalizeByLog') return ['log10', ['max', value, 1e-9]];
  return value;
}

function symbolClasses(renderer: EsriRenderer | undefined): SymbolClass[] {
  if (!renderer) return [];
  if (renderer.type === 'uniqueValue') {
    const key = uniqueValueKey(renderer);
    if (!key) return renderer.defaultSymbol ? [{ symbol: renderer.defaultSymbol }] : [];
    const values: string[] = [];
    const classes: SymbolClass[] = [];
    for (const info of renderer.uniqueValueInfos ?? []) {
      if (!info.symbol) continue;
      const value = normalizeUniqueValue(info.value, renderer);
      values.push(value);
      classes.push({ symbol: info.symbol, filter: ['==', key, value] });
    }
    if (renderer.defaultSymbol) {
      // Drawn below the listed values.
      classes.unshift({ symbol: renderer.defaultSymbol, filter: ['!', ['in', key, ['literal', values]]] });
    }
    return classes;
  }
  if (renderer.type === 'classBreaks') {
    const value = classBreakValue(renderer);
    if (!value || !renderer.field) return renderer.defaultSymbol ? [{ symbol: renderer.defaultSymbol }] : [];
    const hasValue: Expression = ['!=', ['get', renderer.field], null];
    const classes: SymbolClass[] = [];
    let lower = renderer.minValue;
    (renderer.classBreakInfos ?? []).forEach((info, index) => {
      const min = info.classMinValue ?? lower;
      const conditions: Expression[] = [hasValue, ['<=', value, info.classMaxValue]];
      if (min !== undefined) conditions.push([index === 0 ? '>=' : '>', value, min]);
      if (info.symbol) classes.push({ symbol: info.symbol, filter: ['all', ...conditions] });
      lower = info.classMaxValue;
    });
    if (renderer.defaultSymbol) {
      const listed = classes.map((symbolClass) => symbolClass.filter!);
      classes.unshift({
        symbol: renderer.defaultSymbol,
        filter: listed.length > 0 ? ['!', ['any', ...listed]] : ['literal', true],
      });
    }
    return classes;
  }
  return renderer.symbol ? [{ symbol: renderer.symbol }] : [];
}

function withFilter(layer: StyleLayer, filter: Expression | undefined): StyleLayer {
  return filter ? { ...layer, filter } : layer;
}

function outlineLayer(
  id: string,
  outline: EsriSymbol['outline'],
  opacity: number,
  filter: Expression | undefined,
): StyleLayer | null {
  const color = esriColorToCss(outline?.color);
  const width = pointsToPixels(outline?.width, 0);
  if (!color || width <= 0 || outline?.style === 'esriSLSNull') return null;
  const dash = esriDashArray(outline?.style);
  return withFilter(
    {
      id,
      type: 'line',
      layout: { 'line-join': 'round', 'line-cap': dash ? 'butt' : 'round' },
      paint: {
        'line-color': color,
        'line-width': width,
        'line-opacity': opacity,
        ...(dash ? { 'line-dasharray': dash } : {}),
      },
    },
    filter,
  );
}

function iconLayer(
  id: string,
  imageId: string,
  symbol: EsriSymbol,
  opacity: number,
  filter: Expression | undefined,
): StyleLayer {
  const offset = [pointsToPixels(symbol.xoffset), -pointsToPixels(symbol.yoffset)];
  return withFilter(
    {
      id,
      type: 'symbol',
      layout: {
        'icon-image': imageId,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        ...(symbol.angle ? { 'icon-rotate': -symbol.angle, 'icon-rotation-alignment': 'map' } : {}),
        ...(offset[0] || offset[1] ? { 'icon-offset': offset } : {}),
      },
      paint: { 'icon-opacity': opacity },
    },
    filter,
  );
}

function symbolLayers(
  symbol: EsriSymbol,
  index: number,
  filter: Expression | undefined,
  opacity: number,
  options: RendererStyleOptions,
  images: RendererImage[],
): StyleLayer[] {
  const id = `esri-${index}`;
  const imageId = `${options.imagePrefix}${index}`;
  switch (symbol.type) {
    case 'esriSFS':
    case 'esriPFS': {
      const layers: StyleLayer[] = [];
      if (symbol.type === 'esriPFS') {
        const url = pictureUrl(symbol, options.baseUrl);
        if (url) {
          images.push({ id: imageId, url, width: pointsToPixels(symbol.width, 16) });
          layers.push(
            withFilter(
              { id: `${id}-fill`, type: 'fill', paint: { 'fill-pattern': imageId, 'fill-opacity': opacity } },
              filter,
            ),
          );
        }
      } else {
        const hatch = hatchPatternSvg(symbol);
        const color = esriColorToCss(symbol.color);
        if (hatch) {
          images.push({ id: imageId, url: svgDataUrl(hatch) });
          layers.push(
            withFilter(
              { id: `${id}-fill`, type: 'fill', paint: { 'fill-pattern': imageId, 'fill-opacity': opacity } },
              filter,
            ),
          );
        } else if (color && symbol.style !== 'esriSFSNull') {
          layers.push(
            withFilter(
              { id: `${id}-fill`, type: 'fill', paint: { 'fill-color': color, 'fill-opacity': opacity } },
              filter,
            ),
          );
        }
      }
      const outline = outlineLayer(`${id}-outline`, symbol.outline, opacity, filter);
      return outline ? [...layers, outline] : layers;
    }
    case 'esriSLS': {
      const line = outlineLayer(id, symbol, opacity, filter);
      return line ? [line] : [];
    }
    case 'esriSMS': {
      const size = pointsToPixels(symbol.size, 8);
      if (!symbol.style || symbol.style === 'esriSMSCircle') {
        const stroke = esriColorToCss(symbol.outline?.color);
        const offset = [pointsToPixels(symbol.xoffset), -pointsToPixels(symbol.yoffset)];
        return [
          withFilter(
            {
              id,
              type: 'circle',
              paint: {
                'circle-radius': size / 2,
                'circle-color': esriColorToCss(symbol.color) ?? 'rgba(0, 0, 0, 0)',
                'circle-opacity': opacity,
                ...(stroke
                  ? {
                      'circle-stroke-color': stroke,
                      'circle-stroke-width': pointsToPixels(symbol.outline?.width, 1),
                      'circle-stroke-opacity': opacity,
                    }
                  : {}),
                ...(offset[0] || offset[1] ? { 'circle-translate': offset } : {}),
              },
            },
            filter,
          ),
        ];
      }
      // Other shapes are drawn as icons, at twice their size for sharp edges.
      const doubled = {
        ...symbol,
        outline: symbol.outline ? { ...symbol.outline, width: (symbol.outline.width ?? 0) * 2 } : null,
      };
      images.push({ id: imageId, url: svgDataUrl(markerShapeSvg(doubled, size * 2)), pixelRatio: 2 });
      return [iconLayer(id, imageId, symbol, opacity, filter)];
    }
    case 'esriPMS': {
      const url = pictureUrl(symbol, options.baseUrl);
      if (!url) return [];
      images.push({ id: imageId, url, width: pointsToPixels(symbol.width, 16) });
      return [iconLayer(id, imageId, symbol, opacity, filter)];
    }
    default:
      return [];
  }
}

const FALLBACK_COLOR = '#2563eb';

/** A plain style for layers whose renderer cannot be translated. */
export function fallbackStyle(kind: GeometryKind | null): StyleLayer[] {
  switch (kind) {
    case 'point':
      return [
        {
          id: 'esri-default',
          type: 'circle',
          paint: {
            'circle-radius': 5,
            'circle-color': FALLBACK_COLOR,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 1,
          },
        },
      ];
    case 'line':
      return [{ id: 'esri-default', type: 'line', paint: { 'line-color': FALLBACK_COLOR, 'line-width': 2 } }];
    case 'polygon':
      return [
        {
          id: 'esri-default-fill',
          type: 'fill',
          paint: { 'fill-color': FALLBACK_COLOR, 'fill-opacity': 0.25 },
        },
        {
          id: 'esri-default-outline',
          type: 'line',
          paint: { 'line-color': FALLBACK_COLOR, 'line-width': 1 },
        },
      ];
    default:
      return [
        {
          id: 'esri-default-fill',
          type: 'fill',
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': FALLBACK_COLOR, 'fill-opacity': 0.25 },
        },
        { id: 'esri-default-line', type: 'line', paint: { 'line-color': FALLBACK_COLOR, 'line-width': 1.5 } },
        {
          id: 'esri-default-point',
          type: 'circle',
          filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-radius': 5, 'circle-color': FALLBACK_COLOR },
        },
      ];
  }
}

/** MapLibre style layers (bottom to top) and the pictures they need for a layer's `drawingInfo`. */
export function rendererToStyle(
  drawingInfo: EsriDrawingInfo | undefined,
  geometryType: string | undefined,
  options: RendererStyleOptions,
): RendererStyle {
  const opacity = 1 - Math.min(Math.max(drawingInfo?.transparency ?? 0, 0), 100) / 100;
  const images: RendererImage[] = [];
  const style = symbolClasses(drawingInfo?.renderer).flatMap((symbolClass, index) =>
    symbolLayers(symbolClass.symbol, index, symbolClass.filter, opacity, options, images),
  );
  if (style.length === 0) return { style: fallbackStyle(geometryKindOf(geometryType)), images: [] };
  return { style, images };
}
