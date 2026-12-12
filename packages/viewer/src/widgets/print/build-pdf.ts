import type { LegendItem, LegendSymbol, PageOrientation, PaperSize } from '@ignaciofagian/gisbuilder-config';
import type { GState as JsPdfGState, jsPDF as JsPdf } from 'jspdf';
import type { Translate } from '@/core/i18n';
import { parseCssColor, type RgbaColor } from '@/lib/css-color';
import {
  computePageLayout,
  formatScaleLength,
  niceScaleLength,
  roundScale,
  scaleDenominator,
  type Rect,
} from './paper';
import { groundWidthMeters, type RenderedMap } from './render-map';

export interface PrintLegendEntry {
  title: string;
  items: readonly LegendItem[];
}

export interface PdfOptions {
  title: string;
  paper: PaperSize;
  orientation: PageOrientation;
  includeLegend: boolean;
  includeScale: boolean;
  includeAttribution: boolean;
  legend: readonly PrintLegendEntry[];
  /** Data URLs of legend images, keyed by image URL (images that could not be loaded are skipped). */
  legendImages: ReadonlyMap<string, string>;
  locale: string;
  /** Translates the texts printed on the page (print widget namespace). */
  t: Translate;
}

/*
 * The PDF is a printed document, not application UI: it always uses dark ink
 * on white paper whatever the app theme is.
 */
const INK = { r: 33, g: 37, b: 41 };
const MUTED_INK = { r: 108, g: 117, b: 125 };
const RULE = { r: 206, g: 212, b: 218 };
const PAPER = { r: 255, g: 255, b: 255 };

type Rgb = Pick<RgbaColor, 'r' | 'g' | 'b'>;

/** A PDF document with the jsPDF graphics state constructor (both are loaded on demand). */
interface Pdf {
  doc: JsPdf;
  GState: typeof JsPdfGState;
}

const SWATCH_MM = 4.5;
const LEGEND_LINE_MM = 5.5;

function setText(doc: JsPdf, color: Rgb, size: number, style: 'normal' | 'bold' = 'normal'): void {
  doc.setTextColor(color.r, color.g, color.b);
  doc.setFontSize(size);
  doc.setFont('helvetica', style);
}

/** Draws with the given fill and stroke colors, honouring their alpha. Draws nothing when both are invisible. */
function withSymbolColors(
  { doc, GState }: Pdf,
  fill: string | undefined,
  stroke: string | undefined,
  draw: (style: 'F' | 'S' | 'FD') => void,
): void {
  const fillColor = fill ? parseCssColor(fill) : null;
  const strokeColor = stroke ? parseCssColor(stroke) : null;
  const hasFill = fillColor !== null && fillColor.a > 0;
  const hasStroke = strokeColor !== null && strokeColor.a > 0;
  if (!hasFill && !hasStroke) return;

  doc.saveGraphicsState();
  const gState = new GState({
    opacity: hasFill ? fillColor.a : 1,
    'stroke-opacity': hasStroke ? strokeColor.a : 1,
  });
  doc.setGState(gState);
  if (hasFill) doc.setFillColor(fillColor.r, fillColor.g, fillColor.b);
  if (hasStroke) doc.setDrawColor(strokeColor.r, strokeColor.g, strokeColor.b);
  draw(hasFill && hasStroke ? 'FD' : hasFill ? 'F' : 'S');
  doc.restoreGraphicsState();
}

function drawSwatch(
  pdf: Pdf,
  symbol: LegendSymbol,
  x: number,
  y: number,
  images: ReadonlyMap<string, string>,
): void {
  const { doc } = pdf;
  const size = SWATCH_MM;
  switch (symbol.type) {
    case 'fill':
      doc.setLineWidth(Math.min(symbol.outlineWidth ?? 0.3, 1) * 0.35);
      withSymbolColors(pdf, symbol.color, symbol.outlineColor, (style) => doc.rect(x, y, size, size, style));
      break;
    case 'line':
      doc.setLineWidth(Math.min(Math.max(symbol.width, 1), 6) * 0.3);
      if (symbol.dashArray)
        doc.setLineDashPattern(
          symbol.dashArray.map((value) => value * 0.4),
          0,
        );
      withSymbolColors(pdf, undefined, symbol.color, () => doc.line(x, y + size / 2, x + size, y + size / 2));
      doc.setLineDashPattern([], 0);
      break;
    case 'circle': {
      const radius = Math.min(Math.max(symbol.radius, 2), 8) * 0.28;
      doc.setLineWidth(Math.min(symbol.outlineWidth ?? 0.5, 2) * 0.3);
      withSymbolColors(pdf, symbol.color, symbol.outlineColor, (style) =>
        doc.circle(x + size / 2, y + size / 2, radius, style),
      );
      break;
    }
    case 'image': {
      const dataUrl = images.get(symbol.url);
      if (dataUrl) doc.addImage(dataUrl, 'PNG', x, y, size, size);
      break;
    }
  }
}

/** Writes the legend column; entries that do not fit are summarized at the bottom. */
function drawLegend(
  pdf: Pdf,
  area: Rect,
  entries: readonly PrintLegendEntry[],
  images: ReadonlyMap<string, string>,
  t: Translate,
): void {
  const { doc } = pdf;
  let y = area.y + 4;
  const bottom = area.y + area.height;
  setText(doc, INK, 10, 'bold');
  doc.text(t('pdf.legend'), area.x, y);
  y += 6;

  let skipped = 0;
  for (const entry of entries) {
    const needed = 5 + entry.items.length * LEGEND_LINE_MM;
    if (y + Math.min(needed, 5 + LEGEND_LINE_MM) > bottom) {
      skipped++;
      continue;
    }
    setText(doc, INK, 8, 'bold');
    const titleLines = doc.splitTextToSize(entry.title, area.width) as string[];
    doc.text(titleLines, area.x, y);
    y += titleLines.length * 3.6 + 1;
    for (const item of entry.items) {
      if (y + LEGEND_LINE_MM > bottom) {
        skipped++;
        break;
      }
      drawSwatch(pdf, item.symbol, area.x, y - 1, images);
      setText(doc, INK, 7.5);
      const label = (doc.splitTextToSize(item.label, area.width - SWATCH_MM - 2) as string[])[0] ?? '';
      doc.text(label, area.x + SWATCH_MM + 2, y + 2.6);
      y += LEGEND_LINE_MM;
    }
    y += 2;
  }
  if (skipped > 0) {
    setText(doc, MUTED_INK, 7);
    doc.text(t('pdf.legendOverflow'), area.x, bottom - 1);
  }
}

function drawScaleBar(
  doc: JsPdf,
  footer: Rect,
  mapArea: Rect,
  rendered: RenderedMap,
  locale: string,
  t: Translate,
): number {
  const groundWidth = groundWidthMeters(rendered);
  const metersPerMm = groundWidth / mapArea.width;
  const barMeters = niceScaleLength(metersPerMm * Math.min(50, mapArea.width / 4));
  if (barMeters <= 0) return footer.x;
  const barWidth = barMeters / metersPerMm;
  const x = footer.x;
  const y = footer.y + 4;

  doc.setFillColor(INK.r, INK.g, INK.b);
  doc.setDrawColor(INK.r, INK.g, INK.b);
  doc.setLineWidth(0.25);
  doc.rect(x, y, barWidth / 2, 1.6, 'FD');
  doc.setFillColor(PAPER.r, PAPER.g, PAPER.b);
  doc.rect(x + barWidth / 2, y, barWidth / 2, 1.6, 'FD');

  setText(doc, INK, 7);
  doc.text('0', x, y + 5, { align: 'center' });
  doc.text(formatScaleLength(barMeters), x + barWidth, y + 5, { align: 'center' });
  const denominator = roundScale(scaleDenominator(groundWidth, mapArea.width));
  setText(doc, MUTED_INK, 7);
  doc.text(t('pdf.scale', { denominator: denominator.toLocaleString(locale) }), x + barWidth + 8, y + 2);
  return x + barWidth + 8;
}

/** Composes the printable page: title, map image, optional legend, scale bar and attribution. */
export async function buildPdf(rendered: RenderedMap, options: PdfOptions): Promise<Blob> {
  const { jsPDF, GState } = await import('jspdf');
  const withLegend = options.includeLegend && options.legend.length > 0;
  const layout = computePageLayout(options.paper, options.orientation, withLegend);
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: options.paper,
    compress: true,
  });
  const pdf: Pdf = { doc, GState };

  // Title
  setText(doc, INK, 16, 'bold');
  const title =
    (doc.splitTextToSize(options.title || options.t('untitledMap'), layout.title.width) as string[])[0] ?? '';
  doc.text(title, layout.title.x, layout.title.y + 7);
  setText(doc, MUTED_INK, 8);
  doc.text(
    new Date().toLocaleDateString(options.locale, { dateStyle: 'long' }),
    layout.title.x + layout.title.width,
    layout.title.y + 7,
    {
      align: 'right',
    },
  );

  // Map, letterboxed to keep its aspect ratio inside the map area.
  const { map } = layout;
  const ratio = rendered.canvas.width / rendered.canvas.height;
  const width = Math.min(map.width, map.height * ratio);
  const height = width / ratio;
  const mapRect: Rect = {
    x: map.x + (map.width - width) / 2,
    y: map.y + (map.height - height) / 2,
    width,
    height,
  };
  doc.addImage(
    rendered.canvas,
    'JPEG',
    mapRect.x,
    mapRect.y,
    mapRect.width,
    mapRect.height,
    undefined,
    'FAST',
  );
  doc.setDrawColor(RULE.r, RULE.g, RULE.b);
  doc.setLineWidth(0.3);
  doc.rect(mapRect.x, mapRect.y, mapRect.width, mapRect.height, 'S');

  if (withLegend && layout.legend)
    drawLegend(pdf, layout.legend, options.legend, options.legendImages, options.t);

  // Footer
  doc.setDrawColor(RULE.r, RULE.g, RULE.b);
  doc.line(layout.footer.x, layout.footer.y, layout.footer.x + layout.footer.width, layout.footer.y);
  if (options.includeScale) drawScaleBar(doc, layout.footer, mapRect, rendered, options.locale, options.t);
  if (options.includeAttribution && rendered.attributions.length > 0) {
    setText(doc, MUTED_INK, 6.5);
    const text = doc.splitTextToSize(rendered.attributions.join(' | '), layout.footer.width / 2) as string[];
    doc.text(text.slice(0, 3), layout.footer.x + layout.footer.width, layout.footer.y + 4, {
      align: 'right',
    });
  }

  return doc.output('blob');
}
