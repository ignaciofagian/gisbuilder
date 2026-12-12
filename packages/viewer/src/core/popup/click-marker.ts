import * as maplibregl from 'maplibre-gl';

/** Wait before showing the loading state, so answers that come back at once never flash a spinner. */
export const LOADING_DELAY_MS = 150;
/** Radius of the marker ring, in pixels (keep in step with `.gb-click-marker` in the styles). */
export const CLICK_MARKER_RADIUS = 9;

export type ClickMarkerState = 'loading' | 'selected';

/**
 * Marks the point the user clicked to identify: a spinning ring while the
 * features load, then a still ring under the open popup, so the clicked
 * point stays visible and the user can tell what the popup describes.
 */
export class ClickMarker {
  private readonly element: HTMLElement;
  private readonly marker: maplibregl.Marker;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private shown = false;

  private readonly map: maplibregl.Map;
  private readonly loadingLabel: string;

  constructor(map: maplibregl.Map, loadingLabel: string) {
    this.map = map;
    this.loadingLabel = loadingLabel;
    this.element = document.createElement('div');
    this.element.className = 'gb-click-marker';
    // MapLibre positions the outer element with a transform; the ring animates its own.
    this.element.appendChild(document.createElement('span'));
    this.marker = new maplibregl.Marker({ element: this.element, anchor: 'center' });
  }

  /** Shows the loading state at `lngLat` if the answer takes longer than `LOADING_DELAY_MS`. */
  loading(lngLat: maplibregl.LngLatLike): void {
    this.clear();
    this.timer = setTimeout(() => this.show(lngLat, 'loading'), LOADING_DELAY_MS);
  }

  /** Marks `lngLat` as the point the open popup describes. */
  select(lngLat: maplibregl.LngLatLike): void {
    this.clear();
    this.show(lngLat, 'selected');
  }

  clear(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.shown) return;
    this.marker.remove();
    this.shown = false;
  }

  private show(lngLat: maplibregl.LngLatLike, state: ClickMarkerState): void {
    this.element.dataset.state = state;
    if (state === 'loading') {
      this.element.removeAttribute('aria-hidden');
      this.element.setAttribute('role', 'status');
      this.element.setAttribute('aria-label', this.loadingLabel);
    } else {
      this.element.removeAttribute('role');
      this.element.removeAttribute('aria-label');
      this.element.setAttribute('aria-hidden', 'true');
    }
    this.marker.setLngLat(lngLat).addTo(this.map);
    this.shown = true;
  }
}
