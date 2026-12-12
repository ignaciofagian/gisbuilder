import * as maplibregl from 'maplibre-gl';
import type { MapMouseEvent } from 'maplibre-gl';
import { createRoot } from 'react-dom/client';
import { type I18n, ViewerI18nProvider } from '../i18n';
import { isAbortError } from '@/lib/async';
import type { MapController } from '../map/map-controller';
import type { IdentifiedFeature } from '../layers/types';
import { PopupContent } from './PopupContent';
import { SHOW_POPUP_EVENT, type ShowPopupData } from './show-popup';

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
    root.render(
      <ViewerI18nProvider i18n={this.i18n}>
        <PopupContent features={features} layerTitles={this.layerTitles} locale={this.i18n.language} />
      </ViewerI18nProvider>,
    );
    const popup = new maplibregl.Popup({ maxWidth: 'none', focusAfterOpen: false })
      .setLngLat(lngLat)
      .setDOMContent(container)
      .addTo(this.controller.map);
    popup.on('close', () => {
      if (this.popup === popup) this.popup = null;
      // Unmount outside of React's current render cycle.
      queueMicrotask(() => root.unmount());
    });
    this.popup = popup;
  }

  private close(): void {
    this.popup?.remove();
    this.popup = null;
  }
}
