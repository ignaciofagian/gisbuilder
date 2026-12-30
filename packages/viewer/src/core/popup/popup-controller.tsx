import * as maplibregl from 'maplibre-gl';
import type { MapMouseEvent } from 'maplibre-gl';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { type I18n, ViewerI18nProvider } from '../i18n';
import { debounce, isAbortError } from '@/lib/async';
import type { MapController } from '../map/map-controller';
import type { IdentifiedFeature } from '../layers/types';
import type { ViewerStore } from '../store/viewer-store';
import { CLICK_MARKER_RADIUS, ClickMarker } from './click-marker';
import { PopupContent } from './PopupContent';
import { findFreeShift, POPUP_MARGIN, sampleCoverage, tallestFreeHeight } from './popup-placement';
import { SHOW_POPUP_EVENT, type ShowPopupData } from './show-popup';

/** Height of the popup tip, in pixels. */
const TIP_SIZE = 12;
/** Gap between the clicked point and the tip, so the tip never sits on the marker or the feature clicked. */
const POINT_OFFSET = CLICK_MARKER_RADIUS + 5;
/** Smallest height the popup is capped to, however crowded the map is. */
const MIN_POPUP_HEIGHT = 160;
/** Wait after a panel opens before looking at what it covers: longer than the panel transitions. */
const PANEL_SETTLE_MS = 250;

/** Whether any part of an element is over another one. */
function overlaps(element: HTMLElement, other: HTMLElement): boolean {
  const a = element.getBoundingClientRect();
  const b = other.getBoundingClientRect();
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * Click-to-identify: collects features from client-side vector layers and
 * from server-side identify (map services), then shows them in a popup.
 */
export class PopupController {
  private popup: maplibregl.Popup | null = null;
  /** Pans the open popup back into the free area. */
  private reposition: (() => void) | null = null;
  private pending: AbortController | null = null;
  private hoverFrame = 0;
  private readonly marker: ClickMarker;
  private readonly layerTitles: ReadonlyMap<string, string>;

  private readonly controller: MapController;
  private readonly i18n: I18n;
  private readonly unsubscribe: () => void;
  private readonly handlePanelOpened = debounce(() => {
    // A popup the user has panned away from stays where it is.
    if (this.popup && overlaps(this.popup.getElement(), this.controller.map.getContainer()))
      this.reposition?.();
  }, PANEL_SETTLE_MS);

  constructor(controller: MapController, i18n: I18n, store: ViewerStore) {
    this.controller = controller;
    this.i18n = i18n;
    this.layerTitles = new Map(controller.config.layers.map((layer) => [layer.id, layer.title]));
    this.marker = new ClickMarker(controller.map, i18n.getFixedT(null, 'core')('popup.loading'));
    this.unsubscribe = store.subscribe((state, previous) => {
      if (state.openPanelIds.some((id) => !previous.openPanelIds.includes(id))) this.handlePanelOpened();
    });
    controller.map.on('click', this.handleClick);
    controller.map.on('mousemove', this.handleMouseMove);
    controller.map.getContainer().addEventListener(SHOW_POPUP_EVENT, this.handleShowPopup);
    controller.map.getContainer().addEventListener('keydown', this.handleKeyDown);
  }

  destroy(): void {
    this.unsubscribe();
    this.handlePanelOpened.cancel();
    const { map } = this.controller;
    map.off('click', this.handleClick);
    map.off('mousemove', this.handleMouseMove);
    map.getContainer().removeEventListener(SHOW_POPUP_EVENT, this.handleShowPopup);
    map.getContainer().removeEventListener('keydown', this.handleKeyDown);
    cancelAnimationFrame(this.hoverFrame);
    this.pending?.abort();
    this.close();
  }

  private readonly handleClick = async (event: MapMouseEvent): Promise<void> => {
    this.pending?.abort();
    this.pending = null;
    // An active map tool (measure, draw, edit...) owns the clicks.
    if (this.controller.layers.identifySuspended()) {
      this.close();
      return;
    }
    const request = new AbortController();
    this.pending = request;
    // The previous popup goes at once: it describes another point, and could cover the new one.
    this.close();
    this.marker.loading(event.lngLat);

    // Features drawn on the client show at once; server-side identify adds to them when it answers.
    const local = this.controller.layers.queryRenderedFeatures(event.point);
    const shown = local.length > 0 ? this.open(event.lngLat, local, { loading: true }) : null;
    let remote: IdentifiedFeature[] = [];
    try {
      remote = await this.controller.layers.identify({
        lngLat: event.lngLat,
        point: event.point,
        signal: request.signal,
      });
    } catch (error) {
      if (!isAbortError(error)) console.warn('Identify failed', error);
    }
    if (request.signal.aborted) return;
    this.pending = null;

    if (shown) {
      // Closed by the user while the server was answering: it stays closed.
      if (this.popup !== shown.popup) return;
      if (remote.length > 0) shown.update([...local, ...remote]);
      this.marker.select(event.lngLat);
      return;
    }
    if (remote.length === 0) {
      this.close();
      return;
    }
    this.open(event.lngLat, remote);
  };

  private readonly handleShowPopup = (event: Event): void => {
    const { lngLat, features } = (event as CustomEvent<ShowPopupData>).detail;
    this.pending?.abort();
    if (features.length === 0) return this.close();
    this.open(maplibregl.LngLat.convert(lngLat), features);
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!this.popup && !this.pending) return;
    this.pending?.abort();
    this.pending = null;
    this.close();
    event.preventDefault();
  };

  private readonly handleMouseMove = (event: MapMouseEvent): void => {
    cancelAnimationFrame(this.hoverFrame);
    this.hoverFrame = requestAnimationFrame(() => {
      const { map } = this.controller;
      // An active map tool (measure, draw, edit...) owns the cursor.
      if (this.controller.layers.identifySuspended()) return;
      const layers = this.controller.layers.getInteractiveStyleLayerIds().filter((id) => map.getLayer(id));
      const hit = layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0;
      map.getCanvas().style.cursor = hit ? 'pointer' : '';
    });
  };

  /**
   * Opens the popup at `lngLat`. With `loading`, the marker under it keeps
   * spinning until more features are added with the returned `update`.
   */
  private open(
    lngLat: maplibregl.LngLat,
    features: IdentifiedFeature[],
    { loading = false } = {},
  ): { popup: maplibregl.Popup; update: (next: IdentifiedFeature[]) => void } {
    this.close();
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (next: IdentifiedFeature[]): void =>
      root.render(
        <ViewerI18nProvider i18n={this.i18n}>
          <PopupContent features={next} layerTitles={this.layerTitles} locale={this.i18n.language} />
        </ViewerI18nProvider>,
      );
    // Rendered before the popup is added, so MapLibre places it with its real size.
    flushSync(() => render(features));
    // Always above the point: the map pans to make room instead of the popup flipping around it.
    const popup = new maplibregl.Popup({
      maxWidth: 'none',
      focusAfterOpen: false,
      anchor: 'bottom',
      offset: POINT_OFFSET,
      // Clicks are handled here: a click elsewhere closes it before identifying the new point.
      closeOnClick: false,
    })
      .setLngLat(lngLat)
      .setDOMContent(container)
      .addTo(this.controller.map);

    // Back into the free area when its content changes size (e.g. paging between features).
    let frame = 0;
    const reposition = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.keepInView(popup, container));
    };
    reposition();
    const resizes = new ResizeObserver(reposition);
    resizes.observe(container);

    popup.on('close', () => {
      if (this.popup === popup) {
        this.popup = null;
        this.reposition = null;
        this.marker.clear();
      }
      cancelAnimationFrame(frame);
      resizes.disconnect();
      // Unmount outside of React's current render cycle.
      queueMicrotask(() => root.unmount());
    });
    this.popup = popup;
    this.reposition = reposition;
    if (loading) this.marker.loading(lngLat);
    else this.marker.select(lngLat);
    return { popup, update: render };
  }

  /**
   * Pans the map so the popup sits where no panel, bar or control covers it,
   * and caps its height to the tallest free stretch of the map.
   */
  private keepInView(popup: maplibregl.Popup, content: HTMLElement): void {
    const { map } = this.controller;
    // A pan this method started (or the user's) is still running: the popup is not where it ends up.
    if (this.popup !== popup || map.isMoving()) return;
    const element = popup.getElement();
    const mapElement = map.getContainer();
    const grid = sampleCoverage(mapElement, element);

    // Tip, offset, marker and margins included, so a capped popup still fits above its point.
    const maxHeight =
      tallestFreeHeight(grid) - 2 * POPUP_MARGIN - TIP_SIZE - POINT_OFFSET - CLICK_MARKER_RADIUS;
    content.style.setProperty('--popup-max-height', `${Math.max(MIN_POPUP_HEIGHT, maxHeight)}px`);

    const mapRect = mapElement.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const { dx, dy } = findFreeShift(grid, {
      left: rect.left - mapRect.left,
      top: rect.top - mapRect.top,
      width: rect.width,
      // Down to the bottom of the marker: the clicked point must stay in the free area too.
      height: rect.height + POINT_OFFSET + CLICK_MARKER_RADIUS,
    });
    if (dx === 0 && dy === 0) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // Moving the popup by (dx, dy) means moving the map center the other way.
    map.panBy([-dx, -dy], { duration: reduceMotion ? 0 : 300 });
  }

  private close(): void {
    const popup = this.popup;
    this.popup = null;
    this.reposition = null;
    popup?.remove();
    this.marker.clear();
  }
}
