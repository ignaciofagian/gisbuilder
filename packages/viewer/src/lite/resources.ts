import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/** The stylesheet emitted next to the lite script (see vite.lite.config.ts). */
export const STYLESHEET_NAME = 'gisbuilder.css';

let stylesheetLoaded = false;
let workerReady = false;

/**
 * Adds the viewer's stylesheet to the page, unless the page links it
 * already, so a single script tag is enough.
 */
export function loadStylesheet(): void {
  if (stylesheetLoaded) return;
  stylesheetLoaded = true;
  const href = new URL(STYLESHEET_NAME, import.meta.url).href;
  const linked = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].some(
    (link) => link.href === href,
  );
  if (linked) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

/**
 * MapLibre's worker, from next to the script. MapLibre resolves it relative
 * to its own module, which bundling breaks; an absolute URL fixes that. When
 * the script comes from a CDN, MapLibre starts the cross-origin worker
 * through a same-origin blob by itself.
 */
export function setupWorker(): void {
  if (workerReady) return;
  workerReady = true;
  setWorkerUrl(new URL(workerUrl, import.meta.url).href);
}
