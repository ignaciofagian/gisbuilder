import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/**
 * MapLibre resolves its worker relative to its own module URL, which breaks
 * once the library is bundled. Pointing it to the worker file emitted by
 * Vite makes it work both in development and in production builds.
 */
export function setupMapLibre(): void {
  setWorkerUrl(workerUrl);
}
