import { Map as MapLibreMap } from 'maplibre-gl';
import { CSS_DPI, fitZoom, metersPerCssPixel, type Size } from './paper';

/*
 * Why a hand-rolled renderer instead of an export plugin:
 * `@watergis/maplibre-gl-export` supports MapLibre 6, but it is a map control
 * that ships its own dialog and styling, and it does not expose a headless API
 * with progress reporting or cancellation. The technique it uses internally
 * (from mpetroff/print-maps) is small and well proven: clone the current style
 * into a hidden map with a higher `pixelRatio`, wait for `idle` and read the
 * canvas. Doing it here keeps the widget's own UI and lets the PDF layout
 * (legend, scale bar, attribution) be composed with jsPDF.
 */

export interface RenderMapOptions {
  /** Requested output size in device pixels. */
  widthPx: number;
  heightPx: number;
  dpi: number;
  signal?: AbortSignal;
  /** Rendering progress between 0 and 1 (an estimate based on elapsed time). */
  onProgress?: (fraction: number) => void;
  /** Gives up when the map does not settle in time (slow tile servers). */
  timeoutMs?: number;
  /** User-facing message of the error thrown on timeout. */
  timeoutMessage: string;
}

export interface RenderedMap {
  canvas: HTMLCanvasElement;
  /** Resolution actually used, lower than requested when the GPU cannot draw that large. */
  dpi: number;
  /** Printed map extent in CSS pixels (before the pixel ratio). */
  cssSize: Size;
  zoom: number;
  centerLatitude: number;
  /** Plain-text attributions of the sources in the printed style. */
  attributions: string[];
}

const DEFAULT_TIMEOUT_MS = 90_000;

/** Largest canvas side the GPU can render to (falls back to a conservative value). */
function maxRenderSize(): number {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const size = gl?.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number | undefined;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return size && size > 0 ? Math.min(size, 16_384) : 4096;
  } catch {
    return 4096;
  }
}

function plainText(html: string): string {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
}

function collectAttributions(map: MapLibreMap): string[] {
  const texts = Object.values(map.getStyle().sources)
    .map((source) =>
      'attribution' in source && typeof source.attribution === 'string' ? plainText(source.attribution) : '',
    )
    .filter(Boolean);
  return [...new Set(texts)];
}

function abortError(): DOMException {
  return new DOMException('Printing was cancelled', 'AbortError');
}

/** Copies runtime images (added with `addImage`, not part of the style JSON) when the print map asks for them. */
function copyMissingImages(source: MapLibreMap, target: MapLibreMap): void {
  target.on('styleimagemissing', ({ id }: { id: string }) => {
    if (target.hasImage(id) || !source.hasImage(id)) return;
    const image = source.getImage(id);
    const { width, height, data } = image.data;
    target.addImage(
      id,
      { width, height, data: new Uint8Array(data) },
      { pixelRatio: image.pixelRatio, sdf: image.sdf },
    );
  });
}

/**
 * Renders the current view of `source` into a canvas of the requested size.
 * The printed area contains at least what is visible on screen.
 */
export async function renderMap(source: MapLibreMap, options: RenderMapOptions): Promise<RenderedMap> {
  const { signal } = options;
  if (signal?.aborted) throw abortError();

  // Keep the canvas within GPU limits by lowering the resolution if needed.
  const limit = maxRenderSize();
  const shrink = Math.min(1, limit / Math.max(options.widthPx, options.heightPx));
  const dpi = Math.floor(options.dpi * shrink);
  const pixelRatio = dpi / CSS_DPI;
  const cssSize = {
    width: Math.round((options.widthPx * shrink) / pixelRatio),
    height: Math.round((options.heightPx * shrink) / pixelRatio),
  };

  const screenCanvas = source.getCanvas();
  const zoom = fitZoom(
    source.getZoom(),
    { width: screenCanvas.clientWidth || cssSize.width, height: screenCanvas.clientHeight || cssSize.height },
    cssSize,
  );

  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  Object.assign(container.style, {
    position: 'fixed',
    top: '0',
    left: '-100000px',
    width: `${cssSize.width}px`,
    height: `${cssSize.height}px`,
    pointerEvents: 'none',
  });
  document.body.append(container);

  let printMap: MapLibreMap | null = null;
  let progressTimer: ReturnType<typeof setInterval> | undefined;
  try {
    printMap = new MapLibreMap({
      container,
      style: source.getStyle(),
      center: source.getCenter(),
      zoom,
      bearing: source.getBearing(),
      pitch: source.getPitch(),
      pixelRatio,
      maxCanvasSize: [limit, limit],
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
    });
    copyMissingImages(source, printMap);

    // Rendering time cannot be known in advance: progress approaches 95% asymptotically.
    const started = Date.now();
    progressTimer = setInterval(() => {
      const elapsed = (Date.now() - started) / 1000;
      options.onProgress?.(0.95 * (1 - Math.exp(-elapsed / 4)));
    }, 250);

    const map = printMap;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error(options.timeoutMessage)),
        options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      );
      const finish = (callback: () => void): void => {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', onAbort);
        callback();
      };
      const onAbort = (): void => finish(() => reject(abortError()));
      signal?.addEventListener('abort', onAbort, { once: true });
      map.once('load', () => map.once('idle', () => finish(resolve)));
      map.on('error', (event) => {
        // Tile errors are not fatal: the map still becomes idle with what it could load.
        console.warn('Print map error', event.error);
      });
    });

    options.onProgress?.(1);
    // Copy the pixels so the WebGL context can be released right away.
    const glCanvas = map.getCanvas();
    const canvas = document.createElement('canvas');
    canvas.width = glCanvas.width;
    canvas.height = glCanvas.height;
    canvas.getContext('2d')?.drawImage(glCanvas, 0, 0);

    return {
      canvas,
      dpi,
      cssSize,
      zoom,
      centerLatitude: source.getCenter().lat,
      attributions: collectAttributions(map),
    };
  } finally {
    clearInterval(progressTimer);
    printMap?.remove();
    container.remove();
  }
}

/** Ground distance covered by the printed map width, in meters. */
export function groundWidthMeters(rendered: RenderedMap): number {
  return metersPerCssPixel(rendered.centerLatitude, rendered.zoom) * rendered.cssSize.width;
}
