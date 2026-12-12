import type { PageOrientation, PaperSize } from '@ignaciofagian/gisbuilder-config';

export const MM_PER_INCH = 25.4;
/** CSS reference resolution: MapLibre renders 1 CSS pixel per 1/96 inch at pixel ratio 1. */
export const CSS_DPI = 96;
const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
/** MapLibre's world size at zoom 0, in CSS pixels. */
const TILE_SIZE = 512;

/** Portrait dimensions in millimeters. Paper names are translated by the widget (`paper.<size>` keys). */
export const PAPER_SIZES_MM: Record<PaperSize, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
  a3: { width: 297, height: 420 },
};

export interface Size {
  width: number;
  height: number;
}

export function pageSizeMm(paper: PaperSize, orientation: PageOrientation): Size {
  const { width, height } = PAPER_SIZES_MM[paper];
  return orientation === 'portrait' ? { width, height } : { width: height, height: width };
}

export function mmToPixels(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageLayout {
  page: Size;
  title: Rect;
  map: Rect;
  /** Legend column, when requested. */
  legend: Rect | null;
  footer: Rect;
}

const MARGIN_MM = 10;
const TITLE_HEIGHT_MM = 14;
const FOOTER_HEIGHT_MM = 14;
const GAP_MM = 5;

/** Legend column width: wide enough for labels, never more than a third of the page. */
function legendWidth(pageWidth: number): number {
  return Math.min(60, Math.round(pageWidth / 3));
}

/** Splits a page into title, map, optional legend column and footer (all in mm). */
export function computePageLayout(
  paper: PaperSize,
  orientation: PageOrientation,
  withLegend: boolean,
): PageLayout {
  const page = pageSizeMm(paper, orientation);
  const contentWidth = page.width - 2 * MARGIN_MM;
  const title: Rect = { x: MARGIN_MM, y: MARGIN_MM, width: contentWidth, height: TITLE_HEIGHT_MM };
  const bodyTop = title.y + title.height;
  const footer: Rect = {
    x: MARGIN_MM,
    y: page.height - MARGIN_MM - FOOTER_HEIGHT_MM,
    width: contentWidth,
    height: FOOTER_HEIGHT_MM,
  };
  const bodyHeight = footer.y - GAP_MM - bodyTop;
  const legendColumn = withLegend ? legendWidth(page.width) : 0;
  const map: Rect = {
    x: MARGIN_MM,
    y: bodyTop,
    width: contentWidth - (withLegend ? legendColumn + GAP_MM : 0),
    height: bodyHeight,
  };
  const legend = withLegend
    ? { x: map.x + map.width + GAP_MM, y: bodyTop, width: legendColumn, height: bodyHeight }
    : null;
  return { page, title, map, legend, footer };
}

/** Ground resolution of a MapLibre map, in meters per CSS pixel. */
export function metersPerCssPixel(latitude: number, zoom: number): number {
  return (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180)) / (TILE_SIZE * 2 ** zoom);
}

/**
 * Scale denominator (the N of 1:N) of a map printed `printedWidthMm` wide
 * that covers `groundWidthM` meters at its center.
 */
export function scaleDenominator(groundWidthM: number, printedWidthMm: number): number {
  return groundWidthM / (printedWidthMm / 1000);
}

/** Rounds a scale denominator for display (1:24,000 rather than 1:23,817). */
export function roundScale(denominator: number): number {
  if (denominator < 1) return 1;
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(denominator)) - 1);
  return Math.round(denominator / magnitude) * magnitude;
}

/** Largest 1, 2 or 5 × 10ⁿ meters that is not longer than `maxMeters`. */
export function niceScaleLength(maxMeters: number): number {
  if (maxMeters <= 0) return 0;
  const magnitude = 10 ** Math.floor(Math.log10(maxMeters));
  const step = [5, 2, 1].find((factor) => factor * magnitude <= maxMeters) ?? 1;
  return step * magnitude;
}

export function formatScaleLength(meters: number): string {
  return meters >= 1000 ? `${meters / 1000} km` : `${meters} m`;
}

/**
 * Zoom that shows at least the same area as the screen map once rendered at
 * `target` CSS pixels, so the print contains what the user sees.
 */
export function fitZoom(screenZoom: number, screen: Size, target: Size): number {
  const ratio = Math.min(target.width / screen.width, target.height / screen.height);
  return screenZoom + Math.log2(ratio);
}

/** File-name friendly version of a title. */
export function fileNameFor(title: string, extension: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${base || 'map'}.${extension}`;
}
