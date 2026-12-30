import type { AppConfig, Basemap, InitialView } from '@ignaciofagian/gisbuilder-config';
import * as maplibregl from 'maplibre-gl';
import type { MapOptions } from 'maplibre-gl';
import { errorMessage } from '@/lib/async';
import { CORE_NAMESPACE, type I18n } from '../i18n';
import { authManager, transformMapRequest } from '../auth';
import { LayerManager } from '../layers/layer-manager';
import type { LayerAdapterRegistry } from '../layers/registry';
import type { ViewerStore } from '../store/viewer-store';
import { carryOverOperationalContent, resolveBasemapStyle } from './basemap';
import { viewFromUrl } from './url-view';
import { ImageRegistry } from './image-registry';

export interface MapControllerOptions {
  container: HTMLElement;
  config: AppConfig;
  store: ViewerStore;
  layerAdapters: LayerAdapterRegistry;
  /** Called for non-fatal runtime errors (e.g. a basemap that fails to load). */
  onError?: (message: string) => void;
  /** The viewer's i18n instance, for MapLibre's built-in UI strings and user-facing errors. */
  i18n: I18n;
  /** Ignore `?center=`/`?zoom=`/`?extent=` in the page URL (e.g. inside the builder preview). */
  ignoreUrlView?: boolean;
}

const FIT_PADDING = 24;

/** MapLibre's built-in UI strings in the viewer's language (fixed when the map is created). */
function mapLibreLocale(i18n: I18n): Record<string, string> {
  const t = i18n.getFixedT(null, CORE_NAMESPACE);
  return {
    'Map.Title': t('mapArea.label'),
    'Popup.Close': t('map.closePopup'),
    'AttributionControl.ToggleAttribution': t('map.toggleAttribution'),
    'AttributionControl.MapFeedback': t('map.mapFeedback'),
  };
}

function initialViewOptions(view: InitialView): Partial<MapOptions> {
  const common = { bearing: view.bearing, pitch: view.pitch };
  if (view.bounds) return { ...common, bounds: view.bounds, fitBoundsOptions: { padding: FIT_PADDING } };
  return { ...common, center: view.center, zoom: view.zoom };
}

function findBasemap(config: AppConfig, basemapId: string): Basemap {
  const basemap =
    config.map.basemaps.find((candidate) => candidate.id === basemapId) ?? config.map.basemaps[0];
  if (!basemap) throw new Error('The app config has no basemaps');
  return basemap;
}

/**
 * Framework-agnostic map engine: creates the MapLibre map and wires the
 * layer manager, basemap switching and images to the viewer store.
 * React components reach it through `useMapController()`.
 */
export class MapController {
  readonly map: maplibregl.Map;
  readonly layers: LayerManager;
  private readonly images: ImageRegistry;
  private readonly cleanups: Array<() => void> = [];
  private destroyed = false;

  private readonly options: MapControllerOptions;

  private constructor(map: maplibregl.Map, options: MapControllerOptions) {
    this.map = map;
    this.options = options;
    this.images = new ImageRegistry(options.config.map.images);
    this.layers = new LayerManager(map, options.config, options.store, options.layerAdapters);
  }

  static async create(options: MapControllerOptions): Promise<MapController> {
    const { config, store, container } = options;
    // Credentials and proxy rules must be in place before the first service request.
    await authManager.configure(config.auth);
    const basemap = findBasemap(config, store.getState().activeBasemapId);
    const style = await resolveBasemapStyle(basemap, config.map.glyphs);

    const map = new maplibregl.Map({
      container,
      style,
      ...initialViewOptions(
        options.ignoreUrlView
          ? config.map.initialView
          : (viewFromUrl(location.search) ?? config.map.initialView),
      ),
      ...(config.map.minZoom !== undefined ? { minZoom: config.map.minZoom } : {}),
      ...(config.map.maxZoom !== undefined ? { maxZoom: config.map.maxZoom } : {}),
      attributionControl: { compact: true },
      locale: mapLibreLocale(options.i18n),
      transformRequest: (url) => transformMapRequest(url),
    });

    // Subscribed right away: MapLibre loads the style on the next animation frame.
    const styleLoaded = map.once('style.load');
    const controller = new MapController(map, options);
    await controller.initialize(styleLoaded);
    return controller;
  }

  get config(): AppConfig {
    return this.options.config;
  }

  /** Returns to the configured initial view. */
  goHome(): void {
    const view = this.options.config.map.initialView;
    if (view.bounds) {
      this.map.fitBounds(view.bounds, { padding: FIT_PADDING, bearing: view.bearing, pitch: view.pitch });
    } else if (view.center && view.zoom !== undefined) {
      this.map.flyTo({ center: view.center, zoom: view.zoom, bearing: view.bearing, pitch: view.pitch });
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cleanups.forEach((cleanup) => cleanup());
    this.layers.destroy();
    this.map.remove();
  }

  /**
   * Wires the map once its style is parsed. It does not wait for MapLibre's
   * `load` event, which only fires when every basemap tile has arrived:
   * operational layers and widgets start while the basemap is still loading.
   */
  private async initialize(styleLoaded: Promise<unknown>): Promise<void> {
    const { map } = this;
    await Promise.all([styleLoaded, this.images.preload()]);
    if (this.destroyed) return;

    this.images.addAllTo(map);
    const onStyleLoad = (): void => this.images.addAllTo(map);
    const onImageMissing = (event: { id: string }): void => void this.images.addTo(map, event.id);
    map.on('style.load', onStyleLoad);
    map.on('styleimagemissing', onImageMissing);
    this.cleanups.push(() => {
      map.off('style.load', onStyleLoad);
      map.off('styleimagemissing', onImageMissing);
    });

    this.cleanups.push(
      this.options.store.subscribe((state, previous) => {
        if (state.activeBasemapId !== previous.activeBasemapId)
          void this.switchBasemap(state.activeBasemapId);
      }),
    );

    // MapLibre only tracks window resizes; panels opening and closing also resize the map.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(this.options.container);
    this.cleanups.push(() => resizeObserver.disconnect());

    // After a sign-in, reload layers that may have failed without credentials.
    let sessions = authManager.getSnapshot().sessions;
    this.cleanups.push(
      authManager.subscribe(() => {
        const next = authManager.getSnapshot().sessions;
        if (next.length > sessions.length) {
          for (const layer of this.options.store.getState().layerConfigs) this.layers.refreshLayer(layer.id);
        }
        sessions = next;
      }),
    );

    // Layers report their own progress in the store; the map is usable before they finish.
    void this.layers.addAll();
  }

  /** Switches to a basemap, unless another one is chosen while its style loads. */
  private async switchBasemap(basemapId: string): Promise<void> {
    const outdated = (): boolean =>
      this.destroyed || this.options.store.getState().activeBasemapId !== basemapId;
    try {
      const style = await resolveBasemapStyle(
        findBasemap(this.options.config, basemapId),
        this.options.config.map.glyphs,
      );
      if (outdated()) return;
      this.map.setStyle(style, { diff: false, transformStyle: carryOverOperationalContent });
    } catch (error) {
      if (outdated()) return;
      this.options.onError?.(
        this.options.i18n.t('map.basemapSwitchError', { ns: CORE_NAMESPACE, message: errorMessage(error) }),
      );
    }
  }
}
