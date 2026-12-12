import type { PageOrientation, PaperSize, PrintFormat } from '@ignaciofagian/gisbuilder-config';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Translate } from '@/core/i18n';
import { buildPdf, type PrintLegendEntry } from './build-pdf';
import { computePageLayout, fileNameFor, mmToPixels, pageSizeMm } from './paper';
import { renderMap } from './render-map';

export interface PrintRequest {
  title: string;
  paper: PaperSize;
  orientation: PageOrientation;
  dpi: number;
  format: PrintFormat;
  includeLegend: boolean;
  includeScale: boolean;
  includeAttribution: boolean;
  legend: readonly PrintLegendEntry[];
  locale: string;
  /** Translates the texts of the page and the user-facing errors (print widget namespace). */
  t: Translate;
}

export type PrintStage = 'rendering' | 'composing';

export interface PrintProgress {
  stage: PrintStage;
  /** Overall progress between 0 and 1. */
  fraction: number;
}

export interface PrintResult {
  blob: Blob;
  fileName: string;
  /** Effective resolution (may be lower than requested on small GPUs). */
  dpi: number;
}

/** Share of the progress bar used by map rendering; the rest is composing the file. */
const RENDER_SHARE = 0.85;

function canvasToPng(canvas: HTMLCanvasElement, errorText: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(errorText))), 'image/png');
  });
}

/** Loads legend images as data URLs for the PDF. Images blocked by CORS are skipped. */
async function loadLegendImages(entries: readonly PrintLegendEntry[]): Promise<Map<string, string>> {
  const urls = new Set(
    entries.flatMap((entry) =>
      entry.items.flatMap((item) => (item.symbol.type === 'image' ? [item.symbol.url] : [])),
    ),
  );
  const images = new Map<string, string>();
  await Promise.all(
    [...urls].map(async (url) => {
      try {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d')?.drawImage(image, 0, 0);
        images.set(url, canvas.toDataURL('image/png'));
      } catch {
        // Leave the swatch empty rather than failing the whole print.
      }
    }),
  );
  return images;
}

/**
 * Produces a PDF page (title, map, legend, scale, attribution) or a PNG of
 * the map alone, sized for the selected paper and resolution.
 */
export async function runPrintJob(
  map: MapLibreMap,
  request: PrintRequest,
  onProgress: (progress: PrintProgress) => void,
  signal: AbortSignal,
): Promise<PrintResult> {
  // PNG output is the map alone, covering the whole printable page.
  const withLegend = request.format === 'pdf' && request.includeLegend && request.legend.length > 0;
  const area =
    request.format === 'pdf'
      ? computePageLayout(request.paper, request.orientation, withLegend).map
      : pageSizeMm(request.paper, request.orientation);

  const rendered = await renderMap(map, {
    widthPx: mmToPixels(area.width, request.dpi),
    heightPx: mmToPixels(area.height, request.dpi),
    dpi: request.dpi,
    signal,
    timeoutMessage: request.t('errors.renderTimeout'),
    onProgress: (fraction) => onProgress({ stage: 'rendering', fraction: fraction * RENDER_SHARE }),
  });

  onProgress({ stage: 'composing', fraction: RENDER_SHARE });
  if (signal.aborted) throw new DOMException('Printing was cancelled', 'AbortError');

  if (request.format === 'png') {
    return {
      blob: await canvasToPng(rendered.canvas, request.t('errors.encodeImage')),
      fileName: fileNameFor(request.title, 'png'),
      dpi: rendered.dpi,
    };
  }

  const legendImages = withLegend ? await loadLegendImages(request.legend) : new Map<string, string>();
  const blob = await buildPdf(rendered, {
    title: request.title,
    paper: request.paper,
    orientation: request.orientation,
    includeLegend: withLegend,
    includeScale: request.includeScale,
    includeAttribution: request.includeAttribution,
    legend: request.legend,
    legendImages,
    locale: request.locale,
    t: request.t,
  });
  return { blob, fileName: fileNameFor(request.title, 'pdf'), dpi: rendered.dpi };
}
