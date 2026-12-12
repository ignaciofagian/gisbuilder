import {
  Map as MapLibreMap,
  type LayerSpecification,
  type MapSourceDataEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import { debounce } from '@/lib/async';

/*
 * Why a second, synchronized map instead of @maplibre/maplibre-gl-compare:
 * the compare plugin swipes between two complete maps that the app builds
 * and keeps in sync itself, which does not match WAB's Layer Swipe (chosen
 * layers revealed over the *same* map), and MapLibre cannot clip individual
 * style layers. So the chosen layers are hidden in the main map and drawn
 * by a transparent, non-interactive overlay map that copies their sources
 * and style layers from the main style, follows the main camera, and is
 * clipped with CSS `clip-path` to one side of the divider. Everything else
 * keeps working on the main map, and destroying the overlay restores it.
 */

export interface SwipeOverlayOptions {
  main: MapLibreMap;
  /** Element (filling the main map container) the overlay map is created in. */
  container: HTMLElement;
  /** MapLibre style layer ids of the swiped layers, read on every sync (they change while layers reload). */
  getStyleLayerIds: () => readonly string[];
  /** Whether a style layer should show (the user's layer visibility). */
  isStyleLayerVisible: (styleLayerId: string) => boolean;
}

const SYNC_DELAY_MS = 50;

export class SwipeOverlay {
  private readonly overlay: MapLibreMap;
  private readonly options: SwipeOverlayOptions;
  /** Style layers hidden in the main map, to restore them. */
  private readonly hidden = new Set<string>();
  private readonly scheduleSync = debounce(() => this.sync(), SYNC_DELAY_MS);
  private destroyed = false;

  constructor(options: SwipeOverlayOptions) {
    this.options = options;
    const { main } = options;
    this.overlay = new MapLibreMap({
      container: options.container,
      style: this.buildStyle(),
      center: main.getCenter(),
      zoom: main.getZoom(),
      bearing: main.getBearing(),
      pitch: main.getPitch(),
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
    });
    this.hideInMain();
    main.on('move', this.followCamera);
    main.on('resize', this.handleResize);
    main.on('styledata', this.scheduleSync);
    main.on('sourcedata', this.handleSourceData);
  }

  /** Re-reads the swiped layers (after the user changes the selection or a layer's visibility). */
  refresh(): void {
    this.scheduleSync();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const { main } = this.options;
    this.scheduleSync.cancel();
    main.off('move', this.followCamera);
    main.off('resize', this.handleResize);
    main.off('styledata', this.scheduleSync);
    main.off('sourcedata', this.handleSourceData);
    this.restoreMain();
    this.overlay.remove();
  }

  private sync(): void {
    if (this.destroyed) return;
    this.hideInMain();
    this.overlay.setStyle(this.buildStyle(), { diff: true });
  }

  /** The swiped layers and their sources, copied from the main style (with their current data and paint). */
  private buildStyle(): StyleSpecification {
    const style = this.options.main.getStyle();
    const wanted = new Set(this.options.getStyleLayerIds());
    const layers: LayerSpecification[] = [];
    const sources: StyleSpecification['sources'] = {};
    for (const layer of style.layers) {
      if (!wanted.has(layer.id) || !('source' in layer)) continue;
      const source = style.sources[layer.source];
      if (!source) continue;
      sources[layer.source] = source;
      const visibility = this.options.isStyleLayerVisible(layer.id) ? 'visible' : 'none';
      layers.push({ ...layer, layout: { ...layer.layout, visibility } } as LayerSpecification);
    }
    return {
      version: 8,
      sources,
      layers,
      ...(style.glyphs ? { glyphs: style.glyphs } : {}),
      ...(style.sprite ? { sprite: style.sprite } : {}),
    };
  }

  /** Hides the swiped layers in the main map (only touching layers whose state differs, to avoid event loops). */
  private hideInMain(): void {
    const { main } = this.options;
    const wanted = new Set(this.options.getStyleLayerIds());
    for (const id of [...this.hidden]) {
      if (!wanted.has(id)) this.restoreLayer(id);
    }
    for (const id of wanted) {
      if (!main.getLayer(id)) continue;
      this.hidden.add(id);
      if (main.getLayoutProperty(id, 'visibility') !== 'none')
        main.setLayoutProperty(id, 'visibility', 'none');
    }
  }

  private restoreMain(): void {
    for (const id of [...this.hidden]) this.restoreLayer(id);
  }

  private restoreLayer(id: string): void {
    this.hidden.delete(id);
    const { main } = this.options;
    try {
      if (!main.getLayer(id)) return;
      main.setLayoutProperty(id, 'visibility', this.options.isStyleLayerVisible(id) ? 'visible' : 'none');
    } catch {
      // The main map is being destroyed.
    }
  }

  private readonly followCamera = (): void => {
    const { main } = this.options;
    this.overlay.jumpTo({
      center: main.getCenter(),
      zoom: main.getZoom(),
      bearing: main.getBearing(),
      pitch: main.getPitch(),
    });
  };

  private readonly handleResize = (): void => {
    this.overlay.resize();
    this.followCamera();
  };

  /** New data in a swiped layer's source (e.g. features reloaded for the extent). */
  private readonly handleSourceData = (event: MapSourceDataEvent): void => {
    if (event.sourceDataType !== 'content' && event.sourceDataType !== 'metadata') return;
    const { main } = this.options;
    // Tiled sources load their own tiles in the overlay; only GeoJSON data has to be copied over.
    if (main.getSource(event.sourceId)?.type !== 'geojson') return;
    const sources = new Set(
      this.options
        .getStyleLayerIds()
        .map((id) => main.getLayer(id)?.source)
        .filter((source): source is string => typeof source === 'string'),
    );
    if (sources.has(event.sourceId)) this.scheduleSync();
  };
}
