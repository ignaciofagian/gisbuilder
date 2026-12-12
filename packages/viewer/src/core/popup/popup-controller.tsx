import * as maplibregl from 'maplibre-gl';
import type { MapMouseEvent } from 'maplibre-gl';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { type I18n, ViewerI18nProvider } from '../i18n';
import { isAbortError } from '@/lib/async';
import type { MapController } from '../map/map-controller';
import type { IdentifiedFeature } from '../layers/types';
import { PopupContent } from './PopupContent';
import { findFreeShift, POPUP_MARGIN, sampleCoverage, tallestFreeHeight } from './popup-placement';
import { SHOW_POPUP_EVENT, type ShowPopupData } from './show-popup';

/** Height of the popup tip, in pixels. */
const TIP_SIZE = 12;
/** Smallest height the popup is capped to, however crowded the map is. */
const MIN_POPUP_HEIGHT = 160;

/**
 * Click-to-identify: collects features from client-side vector layers and
 * from server-side identify (map services), then shows them in a popup.
 */
export class PopupController {
  private popup: maplibregl.Popup | null = null;
  private pending: AbortController | null = null;
  private hoverFrame = 0;
  private readonly layerTitles: ReadonlyMap<string, string>;

  private readonly controller: MapController;
  private readonly i18n: I18n;

  constructor(controller: MapController, i18n: I18n) {
    this.controller = controller;
    this.i18n = i18n;
    this.layerTitles = new Map(controller.config.layers.map((layer) => [layer.id, layer.title]));
    controller.map.on('click', this.handleClick);
    controller.map.on('mousemove', this.handleMouseMove);
    controller.map.getContainer().addEventListener(SHOW_POPUP_EVENT, this.handleShowPopup);
  }

  destroy(): void {
    const { map } = this.controller;
    map.off('click', this.handleClick);
    map.off('mousemove', this.handleMouseMove);
    map.getContainer().removeEventListener(SHOW_POPUP_EVENT, this.handleShowPopup);
    cancelAnimationFrame(this.hoverFrame);
    this.pending?.abort();
    this.close();
  }

  private readonly handleClick = async (event: MapMouseEvent): Promise<void> => {
    this.pending?.abort();
    const request = new AbortController();
    this.pending = request;

    const local = this.controller.layers.queryRenderedFeatures(event.point);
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

    const features = [...local, ...remote];
    if (features.length === 0) {
      this.close();
      return;
    }
    this.open(event.lngLat, features);
  };

  private readonly handleShowPopup = (event: Event): void => {
    const { lngLat, features } = (event as CustomEvent<ShowPopupData>).detail;
    this.pending?.abort();
    if (features.length === 0) return this.close();
    this.open(maplibregl.LngLat.convert(lngLat), features);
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

  private open(lngLat: maplibregl.LngLat, features: IdentifiedFeature[]): void {
    this.close();
    const container = document.createElement('div');
    const root = createRoot(container);
    // Rendered before the popup is added, so MapLibre places it with its real size.
    flushSync(() =>
      root.render(
        <ViewerI18nProvider i18n={this.i18n}>
          <PopupContent features={features} layerTitles={this.layerTitles} locale={this.i18n.language} />
        </ViewerI18nProvider>,
      ),
    );
    // Always above the point: the map pans to make room instead of the popup flipping around it.
    const popup = new maplibregl.Popup({ maxWidth: 'none', focusAfterOpen: false, anchor: 'bottom' })
      .setLngLat(lngLat)
      .setDOMContent(container)
      .addTo(this.controller.map);

    // Back into the free area when its content changes size (e.g. paging between features).
    let frame = requestAnimationFrame(() => this.keepInView(popup, container));
    const resizes = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.keepInView(popup, container));
    });
    resizes.observe(container);

    popup.on('close', () => {
      if (this.popup === popup) this.popup = null;
      cancelAnimationFrame(frame);
      resizes.disconnect();
      // Unmount outside of React's current render cycle.
      queueMicrotask(() => root.unmount());
    });
    this.popup = popup;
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

    // Tip and margins included, so a capped popup still fits above its point.
    const maxHeight = tallestFreeHeight(grid) - 2 * POPUP_MARGIN - TIP_SIZE;
    content.style.setProperty('--popup-max-height', `${Math.max(MIN_POPUP_HEIGHT, maxHeight)}px`);

    const mapRect = mapElement.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const { dx, dy } = findFreeShift(grid, {
      left: rect.left - mapRect.left,
      top: rect.top - mapRect.top,
      width: rect.width,
      height: rect.height,
    });
    if (dx === 0 && dy === 0) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // Moving the popup by (dx, dy) means moving the map center the other way.
    map.panBy([-dx, -dy], { duration: reduceMotion ? 0 : 300 });
  }

  private close(): void {
    this.popup?.remove();
    this.popup = null;
  }
}
