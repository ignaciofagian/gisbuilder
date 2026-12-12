import type { InitialView } from '@ignaciofagian/gisbuilder-config';

/*
 * Map view in the page URL, compatible with Web AppBuilder links:
 * `?center=lng,lat&zoom=z` (`level=` is accepted as an alias of `zoom=`) or
 * `?extent=west,south,east,north`, all in WGS84 degrees.
 */

function numbers(value: string | null, count: number): number[] | null {
  if (!value) return null;
  const parts = value.split(',').map((part) => Number(part.trim()));
  return parts.length >= count && parts.slice(0, count).every(Number.isFinite) ? parts.slice(0, count) : null;
}

/** The view requested in the URL, if any; it overrides the configured initial view. */
export function viewFromUrl(search: string): InitialView | null {
  const params = new URLSearchParams(search);
  const extent = numbers(params.get('extent'), 4);
  if (extent) {
    const [west, south, east, north] = extent as [number, number, number, number];
    if (west < east && south < north && south >= -90 && north <= 90) {
      return { bounds: [west, south, east, north], bearing: 0, pitch: 0 };
    }
  }
  const center = numbers(params.get('center'), 2);
  const zoomParam = params.get('zoom') ?? params.get('level');
  const zoom = zoomParam === null ? Number.NaN : Number(zoomParam);
  if (center && Math.abs(center[1] ?? 0) <= 90) {
    return {
      center: [center[0] ?? 0, center[1] ?? 0],
      zoom: Number.isFinite(zoom) ? Math.min(Math.max(zoom, 0), 24) : 12,
      bearing: 0,
      pitch: 0,
    };
  }
  return null;
}

/** A link to the current page that opens the map at the given view. */
export function urlWithView(href: string, view: { center: [number, number]; zoom: number }): string {
  const url = new URL(href);
  for (const key of ['center', 'zoom', 'level', 'extent']) url.searchParams.delete(key);
  url.searchParams.set('center', `${view.center[0].toFixed(5)},${view.center[1].toFixed(5)}`);
  url.searchParams.set('zoom', view.zoom.toFixed(2));
  return url.href;
}
