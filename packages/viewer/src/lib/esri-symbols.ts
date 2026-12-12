import type { LegendItem } from '@ignaciofagian/gisbuilder-config';
import { trimTrailingSlash } from './url';

/*
 * Esri JSON symbols and renderers (the `drawingInfo` of ArcGIS feature and
 * map service layers), drawn as small SVG pictures. The legend shows them as
 * images, and the renderer conversion (`esri-renderer-style.ts`) uses the
 * same pictures for marker shapes and fill hatches MapLibre cannot draw.
 */

/** `[r, g, b, a]`, each 0-255. */
export type EsriColor = readonly number[];

export interface EsriOutline {
  type?: string;
  style?: string;
  color?: EsriColor | null;
  width?: number;
}

export interface EsriSymbol {
  /** `esriSMS`, `esriSLS`, `esriSFS`, `esriPMS`, `esriPFS`, `esriTS`... */
  type?: string;
  style?: string;
  color?: EsriColor | null;
  /** Marker size, in points. */
  size?: number;
  /** Line width (SLS), or picture width (PMS/PFS), in points. */
  width?: number;
  height?: number;
  angle?: number;
  xoffset?: number;
  yoffset?: number;
  outline?: EsriOutline | null;
  /** Base64 picture (PMS/PFS). */
  imageData?: string;
  contentType?: string;
  /** Picture URL, relative to the layer's `images` resource when not absolute. */
  url?: string;
  /** SVG path of `esriSMSPath` markers. */
  path?: string;
}

export interface EsriUniqueValueInfo {
  value?: string | number | null;
  label?: string;
  description?: string;
  symbol?: EsriSymbol;
}

export interface EsriClassBreakInfo {
  classMinValue?: number;
  classMaxValue: number;
  label?: string;
  description?: string;
  symbol?: EsriSymbol;
}

export interface EsriRenderer {
  /** `simple`, `uniqueValue` or `classBreaks`. */
  type?: string;
  label?: string;
  symbol?: EsriSymbol;
  field1?: string | null;
  field2?: string | null;
  field3?: string | null;
  fieldDelimiter?: string;
  defaultSymbol?: EsriSymbol | null;
  defaultLabel?: string | null;
  uniqueValueInfos?: EsriUniqueValueInfo[];
  field?: string;
  minValue?: number;
  normalizationType?: string;
  normalizationField?: string;
  classBreakInfos?: EsriClassBreakInfo[];
}

export interface EsriDrawingInfo {
  renderer?: EsriRenderer;
  /** 0 (opaque) to 100 (transparent). */
  transparency?: number;
}

/** Esri sizes are in points; MapLibre and CSS use pixels at 96 dpi. */
export const PX_PER_POINT = 4 / 3;

export function pointsToPixels(points: number | undefined, fallback = 0): number {
  return typeof points === 'number' && Number.isFinite(points) ? points * PX_PER_POINT : fallback;
}

/** CSS color of an Esri color, or `null` for a missing (transparent) one. */
export function esriColorToCss(color: EsriColor | null | undefined): string | null {
  if (!Array.isArray(color) || color.length < 3) return null;
  const [r = 0, g = 0, b = 0, a = 255] = color as number[];
  const alpha = Math.round((Math.min(Math.max(a, 0), 255) / 255) * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Dash pattern of an Esri line style, in line widths (as MapLibre's `line-dasharray`). */
export function esriDashArray(style: string | undefined): number[] | undefined {
  switch (style) {
    case 'esriSLSDash':
      return [4, 3];
    case 'esriSLSDot':
      return [1, 2];
    case 'esriSLSDashDot':
      return [4, 2, 1, 2];
    case 'esriSLSDashDotDot':
      return [4, 2, 1, 2, 1, 2];
    case 'esriSLSShortDash':
      return [2, 2];
    case 'esriSLSShortDot':
      return [1, 1];
    case 'esriSLSLongDash':
      return [8, 3];
    case 'esriSLSShortDashDot':
      return [2, 2, 1, 2];
    case 'esriSLSLongDashDot':
      return [8, 3, 1, 3];
    case 'esriSLSShortDashDotDot':
      return [2, 2, 1, 2, 1, 2];
    default:
      return undefined;
  }
}

/** Picture of a PMS/PFS symbol as a URL: its embedded data, or its `url` resolved against `baseUrl`. */
export function pictureUrl(symbol: EsriSymbol, baseUrl?: string): string | null {
  if (symbol.imageData) return `data:${symbol.contentType || 'image/png'};base64,${symbol.imageData}`;
  if (!symbol.url) return null;
  if (/^(data:|https?:)/i.test(symbol.url)) return symbol.url;
  return baseUrl ? `${trimTrailingSlash(baseUrl)}/images/${symbol.url}` : null;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const escapeAttribute = (value: string): string =>
  value.replace(/[&"<>]/g, (char) => `&#${char.charCodeAt(0)};`);

function attributes(values: Record<string, string | number | undefined>): string {
  return Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}="${escapeAttribute(String(value))}"`)
    .join(' ');
}

/**
 * SVG shape of a simple marker, centered in a `size` × `size` box. `size` is
 * the marker size in pixels; the outline is drawn inside the box.
 */
export function markerShapeSvg(symbol: EsriSymbol, size: number): string {
  const fill = esriColorToCss(symbol.color) ?? 'none';
  const stroke = esriColorToCss(symbol.outline?.color) ?? 'none';
  const strokeWidth = stroke === 'none' ? 0 : pointsToPixels(symbol.outline?.width, 1);
  const box = size + strokeWidth;
  const c = box / 2;
  const r = size / 2;
  const paint = attributes({ fill, stroke, 'stroke-width': strokeWidth || undefined });
  let shape: string;
  switch (symbol.style) {
    case 'esriSMSSquare':
      shape = `<rect ${attributes({ x: c - r, y: c - r, width: size, height: size })} ${paint}/>`;
      break;
    case 'esriSMSDiamond':
      shape = `<polygon points="${c},${c - r} ${c + r},${c} ${c},${c + r} ${c - r},${c}" ${paint}/>`;
      break;
    case 'esriSMSTriangle':
      shape = `<polygon points="${c},${c - r} ${c + r},${c + r} ${c - r},${c + r}" ${paint}/>`;
      break;
    case 'esriSMSCross':
    case 'esriSMSX': {
      // Crosses have no area: their color is the line color.
      const line = fill === 'none' ? stroke : fill;
      const d =
        symbol.style === 'esriSMSX'
          ? `M${c - r},${c - r}L${c + r},${c + r}M${c + r},${c - r}L${c - r},${c + r}`
          : `M${c},${c - r}V${c + r}M${c - r},${c}H${c + r}`;
      shape = `<path ${attributes({ d, stroke: line, 'stroke-width': Math.max(strokeWidth, size / 6, 1.5) })} fill="none"/>`;
      break;
    }
    case 'esriSMSPath':
      // Esri paths are drawn in their own coordinates; scale them into the box.
      shape = `<svg ${attributes({ x: c - r, y: c - r, width: size, height: size, viewBox: pathViewBox(symbol.path) })}><path ${attributes({ d: symbol.path ?? '' })} ${paint}/></svg>`;
      break;
    default:
      shape = `<circle ${attributes({ cx: c, cy: c, r: Math.max(r, 0.5) })} ${paint}/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" ${attributes({ width: box, height: box, viewBox: `0 0 ${box} ${box}` })}>${shape}</svg>`;
}

/** A square view box around the numbers of an SVG path (good enough for marker paths). */
function pathViewBox(path: string | undefined): string {
  const numbers = (path?.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  if (numbers.length < 2) return '0 0 16 16';
  const xs = numbers.filter((_, index) => index % 2 === 0);
  const ys = numbers.filter((_, index) => index % 2 === 1);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const side = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
  return `${minX} ${minY} ${side} ${side}`;
}

const HATCH_LINES: Record<string, string> = {
  esriSFSHorizontal: 'M0,4H8',
  esriSFSVertical: 'M4,0V8',
  esriSFSForwardDiagonal: 'M0,8L8,0M-2,2L2,-2M6,10L10,6',
  esriSFSBackwardDiagonal: 'M0,0L8,8M-2,6L2,10M6,-2L10,2',
  esriSFSCross: 'M0,4H8M4,0V8',
  esriSFSDiagonalCross: 'M0,8L8,0M0,0L8,8',
};

/** An 8 × 8 tile of a hatched fill style, or `null` for solid and empty fills. */
export function hatchPatternSvg(symbol: EsriSymbol): string | null {
  const path = symbol.style ? HATCH_LINES[symbol.style] : undefined;
  const color = esriColorToCss(symbol.color);
  if (!path || !color) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8"><path d="${path}" stroke="${color}" stroke-width="1" fill="none"/></svg>`;
}

const SWATCH = 20;

/** The legend picture of a symbol, as an SVG document (or `null` when it has none to draw). */
export function symbolSwatchSvg(symbol: EsriSymbol | null | undefined, baseUrl?: string): string | null {
  if (!symbol?.type) return null;
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${SWATCH}" height="${SWATCH}" viewBox="0 0 ${SWATCH} ${SWATCH}">`;
  switch (symbol.type) {
    case 'esriSFS':
    case 'esriPFS': {
      const outline = esriColorToCss(symbol.outline?.color);
      const outlineWidth = outline ? Math.min(pointsToPixels(symbol.outline?.width, 1), 3) : 0;
      const dash = esriDashArray(symbol.outline?.style)
        ?.map((value) => value * Math.max(outlineWidth, 1))
        .join(' ');
      const hatch = symbol.type === 'esriSFS' ? hatchPatternSvg(symbol) : null;
      const picture = symbol.type === 'esriPFS' ? pictureUrl(symbol, baseUrl) : null;
      const solid = symbol.type === 'esriSFS' && !hatch && symbol.style !== 'esriSFSNull';
      const fill = solid ? (esriColorToCss(symbol.color) ?? 'none') : hatch || picture ? 'url(#p)' : 'none';
      const defs = hatch
        ? `<defs><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse">${hatch.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</pattern></defs>`
        : picture
          ? `<defs><pattern id="p" width="${SWATCH}" height="${SWATCH}" patternUnits="userSpaceOnUse"><image href="${escapeAttribute(picture)}" width="${SWATCH}" height="${SWATCH}"/></pattern></defs>`
          : '';
      return `${open}${defs}<rect ${attributes({ x: 2, y: 2, width: SWATCH - 4, height: SWATCH - 4, fill, stroke: outline ?? 'none', 'stroke-width': outlineWidth || undefined, 'stroke-dasharray': dash })}/></svg>`;
    }
    case 'esriSLS': {
      const color = esriColorToCss(symbol.color);
      if (!color || symbol.style === 'esriSLSNull') return null;
      const width = Math.min(Math.max(pointsToPixels(symbol.width, 1), 1), 6);
      const dash = esriDashArray(symbol.style)
        ?.map((value) => value * width)
        .join(' ');
      return `${open}<line ${attributes({ x1: 2, y1: SWATCH / 2, x2: SWATCH - 2, y2: SWATCH / 2, stroke: color, 'stroke-width': width, 'stroke-dasharray': dash, 'stroke-linecap': dash ? 'butt' : 'round' })}/></svg>`;
    }
    case 'esriSMS': {
      const size = Math.min(Math.max(pointsToPixels(symbol.size, 8), 4), SWATCH - 4);
      const marker = markerShapeSvg(symbol, size);
      const box = Number(/width="([\d.]+)"/.exec(marker)?.[1] ?? size);
      const offset = (SWATCH - box) / 2;
      return `${open}<g transform="translate(${offset} ${offset})">${marker}</g></svg>`;
    }
    case 'esriPMS': {
      const picture = pictureUrl(symbol, baseUrl);
      if (!picture) return null;
      return `${open}<image ${attributes({ href: picture, x: 0, y: 0, width: SWATCH, height: SWATCH, preserveAspectRatio: 'xMidYMid meet' })}/></svg>`;
    }
    default:
      return null;
  }
}

/** A legend item for a symbol. Picture symbols use their own image directly. */
export function symbolLegendItem(
  label: string,
  symbol: EsriSymbol | null | undefined,
  baseUrl?: string,
): LegendItem | null {
  if (!symbol) return null;
  if (symbol.type === 'esriPMS') {
    const url = pictureUrl(symbol, baseUrl);
    if (!url) return null;
    const width = Math.round(pointsToPixels(symbol.width, SWATCH));
    const height = Math.round(pointsToPixels(symbol.height, SWATCH));
    return { label, symbol: { type: 'image', url, width, height } };
  }
  const svg = symbolSwatchSvg(symbol, baseUrl);
  return svg
    ? { label, symbol: { type: 'image', url: svgDataUrl(svg), width: SWATCH, height: SWATCH } }
    : null;
}

/** The legend of a renderer: one item for a simple renderer, one per value or class otherwise. */
export function rendererLegendItems(renderer: EsriRenderer | undefined, baseUrl?: string): LegendItem[] {
  if (!renderer) return [];
  const entries: { label: string; symbol: EsriSymbol | null | undefined }[] = [];
  if (renderer.type === 'uniqueValue') {
    for (const info of renderer.uniqueValueInfos ?? []) {
      entries.push({ label: info.label ?? String(info.value ?? ''), symbol: info.symbol });
    }
  } else if (renderer.type === 'classBreaks') {
    for (const info of renderer.classBreakInfos ?? []) {
      entries.push({ label: info.label ?? String(info.classMaxValue), symbol: info.symbol });
    }
  } else {
    entries.push({ label: renderer.label ?? '', symbol: renderer.symbol });
  }
  if (renderer.type !== 'simple' && renderer.defaultSymbol) {
    entries.push({ label: renderer.defaultLabel || '', symbol: renderer.defaultSymbol });
  }
  return entries.flatMap(({ label, symbol }) => {
    const item = symbolLegendItem(label, symbol, baseUrl);
    return item ? [item] : [];
  });
}
