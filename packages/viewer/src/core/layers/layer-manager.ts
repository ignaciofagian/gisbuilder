import type { AppConfig, Layer, LayerSourceType } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, GeoJSONSourceSpecification, Map as MapLibreMap, PointLike } from 'maplibre-gl';
import { errorMessage } from '@/lib/async';
import { whereToFilterExpression } from '@/lib/sql-where';
import { operationalSourceId, operationalStyleLayerPrefix } from '../map/ids';
import {
  isLayerDrawn,
  type LayerRuntimeState,
  type LayerStatus,
  type ViewerState,
  type ViewerStore,
} from '../store/viewer-store';
import { mergeLayerFilters, type LayerFilter } from './filters';
import { combineOpacity } from './opacity';
import type { LayerAdapterRegistry } from './registry';
import { OPACITY_PROPERTIES, setStyleLayerVisibility } from './style-layers';
import type { IdentifiedFeature, IdentifyRequest, LayerAdapterContext, LayerHandle } from './types';

interface LayerEntry {
  /** Latest config; inline GeoJSON data may be replaced in place. */
  config: Layer;
  readonly abort: AbortController;
  handle?: LayerHandle;
  /** Original opacity paint values per style layer, before user opacity is applied. */
  readonly baseOpacity: Map<string, Record<string, unknown>>;
  /** Whether the layer is currently drawn (its visibility and its groups'). */
  drawn: boolean;
}

const CLICK_TOLERANCE_PX = 4;

/**
 * Owns the operational layers: adds them through their adapters in drawing
 * order and keeps MapLibre in sync with the store (visibility, opacity and
 * the layer list itself, so runtime layers can be added and removed).
 */
export class LayerManager {
  private readonly entries = new Map<string, LayerEntry>();
  /** Adapter work in progress per layer id, so `addLayer` can be awaited. */
  private readonly pending = new Map<string, Promise<void>>();
  private unsubscribe: (() => void) | undefined;

  private readonly map: MapLibreMap;
  private readonly config: AppConfig;
  private readonly store: ViewerStore;
  private readonly adapters: LayerAdapterRegistry;

  constructor(map: MapLibreMap, config: AppConfig, store: ViewerStore, adapters: LayerAdapterRegistry) {
    this.map = map;
    this.config = config;
    this.store = store;
    this.adapters = adapters;
  }

  /** Adds every layer and starts syncing store changes. Never rejects: failures are reported per layer. */
  async addAll(): Promise<void> {
    this.unsubscribe = this.store.subscribe((state, previous) => this.sync(state, previous));
    await Promise.all(this.store.getState().layerConfigs.map((layer) => this.track(layer)));
  }

  /**
   * Adds a layer at runtime, on top of every other layer. It shows up in the
   * store (and therefore in layer lists and legends) right away. Resolves once
   * the adapter has added it to the map; loading errors are reported through
   * the layer status, like for config layers. Throws if the id is already used.
   */
  addLayer(layer: Layer): Promise<void> {
    this.store.getState().addRuntimeLayer(layer);
    return this.pending.get(layer.id) ?? Promise.resolve();
  }

  /** Removes a layer added at runtime. Config layers are left untouched. */
  removeLayer(layerId: string): void {
    this.store.getState().removeRuntimeLayer(layerId);
  }

  /**
   * Replaces the features of a `geojson` layer (config or runtime), e.g. after
   * editing them in memory. The new data becomes part of the layer config, so
   * every consumer of `useLayers()` sees it.
   */
  setGeoJsonData(layerId: string, data: FeatureCollection): void {
    const layer = this.store.getState().layerConfigs.find((candidate) => candidate.id === layerId);
    if (!layer) throw new Error(`Unknown layer "${layerId}"`);
    if (layer.source.type !== 'geojson') throw new Error(`Layer "${layerId}" is not a GeoJSON layer`);
    this.store.getState().replaceLayerConfig({
      ...layer,
      source: { ...layer.source, data: data as unknown as Record<string, unknown> },
    });
  }

  /** Reloads the data of a layer from its source (e.g. after server-side edits). */
  refreshLayer(layerId: string): void {
    this.entries.get(layerId)?.handle?.refresh?.();
  }

  isRuntimeLayer(layerId: string): boolean {
    return this.store.getState().runtimeLayerIds.includes(layerId);
  }

  getLayerConfig(layerId: string): Layer | undefined {
    return this.entries.get(layerId)?.config;
  }

  /**
   * Sets the runtime attribute filter an `owner` (e.g. a widget id) applies to
   * a layer, or removes it with `null`. Filters of every owner are ANDed.
   * Supported for `arcgis-feature` (reloads with the extra `where`),
   * `arcgis-map-image` (`layerDefs`) and `geojson` layers (MapLibre filter
   * from a SQL subset). Throws when the filter cannot be applied to the layer.
   */
  setLayerFilter(layerId: string, filter: LayerFilter | null, owner = 'default'): void {
    if (filter) this.assertLayerFilter(layerId, filter);
    this.store.getState().setLayerFilter(layerId, owner, filter);
  }

  /** The combined runtime filter of a layer (every owner), or `null`. */
  getLayerFilter(layerId: string): LayerFilter | null {
    return mergeLayerFilters(Object.values(this.store.getState().layerFilters[layerId] ?? {}));
  }

  /**
   * The features currently loaded for a vector layer (`geojson`,
   * `arcgis-feature`), as drawn on the map. `null` for other layers or while
   * the layer is not on the map.
   */
  async getFeatures(layerId: string): Promise<FeatureCollection | null> {
    const entry = this.entries.get(layerId);
    if (!entry?.handle) return null;
    const { type } = entry.config.source;
    if (type !== 'geojson' && type !== 'arcgis-feature') return null;
    const source = this.map.getSource<GeoJSONSource>(operationalSourceId(layerId));
    if (!source) return null;
    const data = await source.getData();
    if (data.type === 'FeatureCollection') return data;
    if (data.type === 'Feature') return { type: 'FeatureCollection', features: [data] };
    return { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: data, properties: {} }] };
  }

  /** MapLibre style layer ids drawn for a layer (empty while it is loading). */
  getStyleLayerIds(layerId: string): readonly string[] {
    return this.entries.get(layerId)?.handle?.styleLayerIds ?? [];
  }

  /** Features of visible vector layers with popups under a screen point. */
  queryRenderedFeatures(point: { x: number; y: number }): IdentifiedFeature[] {
    if (this.identifySuspended()) return [];
    const styleLayerToLayer = new Map<string, Layer>();
    for (const entry of this.entries.values()) {
      if (!entry.config.popup || !this.isVisible(entry.config.id)) continue;
      for (const id of entry.handle?.styleLayerIds ?? []) styleLayerToLayer.set(id, entry.config);
    }
    if (styleLayerToLayer.size === 0) return [];

    const box: [PointLike, PointLike] = [
      [point.x - CLICK_TOLERANCE_PX, point.y - CLICK_TOLERANCE_PX],
      [point.x + CLICK_TOLERANCE_PX, point.y + CLICK_TOLERANCE_PX],
    ];
    const seen = new Set<string>();
    const results: IdentifiedFeature[] = [];
    for (const feature of this.map.queryRenderedFeatures(box, { layers: [...styleLayerToLayer.keys()] })) {
      const layer = styleLayerToLayer.get(feature.layer.id);
      if (!layer) continue;
      const key = `${layer.id}:${feature.id ?? JSON.stringify(feature.properties)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        layerId: layer.id,
        // Runtime layers are unknown to consumers that look titles up in the app config.
        sourceTitle: layer.title,
        properties: feature.properties,
        ...(layer.popup ? { popup: layer.popup } : {}),
      });
    }
    return results;
  }

  /** Style layer ids that react to clicks, for hover cursors. */
  getInteractiveStyleLayerIds(): string[] {
    if (this.identifySuspended()) return [];
    return [...this.entries.values()]
      .filter((entry) => entry.config.popup && this.isVisible(entry.config.id))
      .flatMap((entry) => entry.handle?.styleLayerIds ?? []);
  }

  /** Runs server-side identify on visible layers that support it. Failing layers are skipped. */
  async identify(request: IdentifyRequest): Promise<IdentifiedFeature[]> {
    if (this.identifySuspended()) return [];
    const tasks = [...this.entries.values()]
      .filter((entry) => entry.handle?.identify && this.isVisible(entry.config.id))
      .map((entry) => entry.handle!.identify!(request));
    const settled = await Promise.allSettled(tasks);
    return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  }

  destroy(): void {
    this.unsubscribe?.();
    for (const entry of this.entries.values()) {
      entry.abort.abort();
      entry.handle?.dispose?.();
    }
    this.entries.clear();
    this.pending.clear();
  }

  /** Adds a layer and records the pending work until the adapter is done. */
  private track(layer: Layer): Promise<void> {
    const work = this.add(layer).finally(() => {
      if (this.pending.get(layer.id) === work) this.pending.delete(layer.id);
    });
    this.pending.set(layer.id, work);
    return work;
  }

  private async add(layer: Layer): Promise<void> {
    const entry: LayerEntry = {
      config: layer,
      abort: new AbortController(),
      baseOpacity: new Map(),
      drawn: this.isVisible(layer.id),
    };
    this.entries.set(layer.id, entry);
    const report = (status: LayerStatus, error?: string): void => {
      if (!entry.abort.signal.aborted) this.store.getState().setLayerStatus(layer.id, status, error);
    };

    const adapter = this.adapters.get(layer.source.type);
    if (!adapter) {
      report('error', `No adapter registered for source type "${layer.source.type}"`);
      return;
    }

    const context: LayerAdapterContext<LayerSourceType> = {
      map: this.map,
      layer: { ...layer, visible: entry.drawn },
      sourceId: operationalSourceId(layer.id),
      styleLayerIdPrefix: operationalStyleLayerPrefix(layer.id),
      defaultFont: this.config.map.defaultFont,
      getBeforeId: () => this.beforeIdFor(layer.id),
      reportStatus: report,
      signal: entry.abort.signal,
      getFilter: () => this.getLayerFilter(layer.id),
    };

    try {
      const handle = await adapter.add(context as never);
      if (entry.abort.signal.aborted) {
        // Removed while an asynchronous adapter was loading.
        handle.dispose?.();
        this.removeFromMap(layer.id);
        return;
      }
      entry.handle = handle;
      this.captureBaseOpacity(entry);
      this.registerSublayers(layer.id, handle);

      const state = this.store.getState().layers[layer.id];
      if (state) {
        this.applyOpacity(entry, state.opacity);
        // Visibility may have changed while an asynchronous adapter was loading.
        const drawn = this.isVisible(layer.id);
        if (drawn !== context.layer.visible) this.applyVisibility(entry, drawn);
        if (state.status === 'idle') report('ready');
      }
    } catch (error) {
      if (entry.abort.signal.aborted) {
        this.removeFromMap(layer.id);
        return;
      }
      report('error', errorMessage(error));
    }
  }

  private remove(layerId: string): void {
    const entry = this.entries.get(layerId);
    if (!entry) return;
    this.entries.delete(layerId);
    entry.abort.abort();
    entry.handle?.dispose?.();
    this.removeFromMap(layerId);
  }

  /** Removes every MapLibre layer, source and sprite namespaced for a layer id. */
  private removeFromMap(layerId: string): void {
    const { map } = this;
    const sourceId = operationalSourceId(layerId);
    const layerPrefix = operationalStyleLayerPrefix(layerId);
    const ownsSource = (id: string): boolean => id === sourceId || id.startsWith(`${sourceId}__`);

    for (const id of map.getLayersOrder()) {
      if (id.startsWith(layerPrefix)) map.removeLayer(id);
    }
    for (const id of Object.keys(map.getStyle()?.sources ?? {})) {
      if (ownsSource(id) && map.getSource(id)) map.removeSource(id);
    }
    if (map.getSprite().some((sprite) => sprite.id === sourceId)) map.removeSprite(sourceId);
  }

  /** First style layer of any layer above `layerId` in the drawing order. */
  private beforeIdFor(layerId: string): string | undefined {
    const order = this.store.getState().layerConfigs.map((layer) => layer.id);
    const index = order.indexOf(layerId);
    if (index < 0) return undefined;
    const above = order.slice(index + 1).map(operationalStyleLayerPrefix);
    if (above.length === 0) return undefined;
    return this.map.getLayersOrder().find((id) => above.some((prefix) => id.startsWith(prefix)));
  }

  /** Whether a layer is drawn: it is visible and so is every group above it. */
  private isVisible(layerId: string): boolean {
    return isLayerDrawn(this.store.getState(), layerId);
  }

  /**
   * Publishes a map service's sub-layer tree to the store. A tree already in
   * the store (the layer was re-created) keeps the user's choices.
   */
  private registerSublayers(layerId: string, handle: LayerHandle): void {
    if (!handle.sublayers) return;
    const { infos, initialVisible, customSymbology } = handle.sublayers;
    const existing = this.store.getState().sublayers[layerId];
    const sameTree =
      existing !== undefined &&
      existing.infos.length === infos.length &&
      existing.infos.every((info, index) => info.id === infos[index]?.id);
    if (sameTree) {
      handle.onSublayerVisibilityChange?.(existing.visible);
      return;
    }
    this.store.getState().setSublayerInfos(layerId, infos, initialVisible, customSymbology);
  }

  /** A map tool (e.g. measuring) owns map clicks, so features must not be identified. */
  identifySuspended(): boolean {
    return this.store.getState().activeMapToolId !== null;
  }

  private sync(state: ViewerState, previous: ViewerState): void {
    if (state.layerConfigs !== previous.layerConfigs) this.syncLayerList(state.layerConfigs);
    if (state.layers !== previous.layers) this.syncLayerStates(state.layers, previous.layers);
    if (
      state.layers !== previous.layers ||
      state.groupVisibility !== previous.groupVisibility ||
      state.layerConfigs !== previous.layerConfigs
    ) {
      this.syncDrawnLayers();
    }
    if (state.sublayers !== previous.sublayers) this.syncSublayers(state, previous);
    if (state.layerFilters !== previous.layerFilters) this.syncLayerFilters(state, previous);
  }

  private syncLayerList(layers: readonly Layer[]): void {
    const wanted = new Set(layers.map((layer) => layer.id));
    for (const layerId of [...this.entries.keys()]) {
      if (!wanted.has(layerId)) this.remove(layerId);
    }
    for (const layer of layers) {
      const entry = this.entries.get(layer.id);
      if (!entry) void this.track(layer);
      else if (entry.config !== layer) this.applyConfigChange(entry, layer);
    }
  }

  /** Updates inline GeoJSON in place; any other config change re-creates the layer. */
  private applyConfigChange(entry: LayerEntry, layer: Layer): void {
    const previous = entry.config;
    if (
      previous.source.type === 'geojson' &&
      layer.source.type === 'geojson' &&
      previous.style === layer.style
    ) {
      entry.config = layer;
      const source = this.map.getSource<GeoJSONSource>(operationalSourceId(layer.id));
      source?.setData(layer.source.data as GeoJSONSourceSpecification['data']);
      return;
    }
    this.remove(layer.id);
    void this.track(layer);
  }

  private syncLayerStates(
    next: Record<string, LayerRuntimeState>,
    previous: Record<string, LayerRuntimeState>,
  ): void {
    for (const [layerId, state] of Object.entries(next)) {
      const before = previous[layerId];
      const entry = this.entries.get(layerId);
      if (!entry?.handle || state === before) continue;
      if (state.opacity !== before?.opacity) this.applyOpacity(entry, state.opacity);
    }
  }

  /** Shows and hides layers after their own or their groups' visibility changed. */
  private syncDrawnLayers(): void {
    for (const [layerId, entry] of this.entries) {
      if (!entry.handle) continue;
      const drawn = this.isVisible(layerId);
      if (drawn !== entry.drawn) this.applyVisibility(entry, drawn);
    }
  }

  private syncSublayers(state: ViewerState, previous: ViewerState): void {
    for (const [layerId, sublayers] of Object.entries(state.sublayers)) {
      const before = previous.sublayers[layerId];
      if (before?.visible === sublayers.visible) continue;
      this.entries.get(layerId)?.handle?.onSublayerVisibilityChange?.(sublayers.visible);
    }
  }

  private syncLayerFilters(state: ViewerState, previous: ViewerState): void {
    const layerIds = new Set([...Object.keys(state.layerFilters), ...Object.keys(previous.layerFilters)]);
    for (const layerId of layerIds) {
      if (state.layerFilters[layerId] === previous.layerFilters[layerId]) continue;
      this.entries.get(layerId)?.handle?.onFilterChange?.(this.getLayerFilter(layerId));
    }
  }

  /** Throws when a filter cannot be applied to a layer (unknown layer, unsupported SQL...). */
  assertLayerFilter(layerId: string, filter: LayerFilter): void {
    const layer = this.store.getState().layerConfigs.find((candidate) => candidate.id === layerId);
    if (!layer) throw new Error(`Unknown layer "${layerId}"`);
    const { source } = layer;
    if (source.type === 'geojson') {
      if (filter.where) whereToFilterExpression(filter.where);
    } else if (source.type === 'arcgis-map-image') {
      if (filter.where && !source.sublayers?.length) {
        throw new Error(`Layer "${layerId}" lists no sub-layers; filter specific sub-layers instead`);
      }
    } else if (source.type !== 'arcgis-feature') {
      throw new Error(`Layers with a "${source.type}" source cannot be filtered`);
    }
  }

  private applyVisibility(entry: LayerEntry, visible: boolean): void {
    if (!entry.handle) return;
    entry.drawn = visible;
    setStyleLayerVisibility(this.map, entry.handle.styleLayerIds, visible);
    entry.handle.onVisibilityChange?.(visible);
  }

  private captureBaseOpacity(entry: LayerEntry): void {
    for (const id of entry.handle?.styleLayerIds ?? []) {
      const type = this.map.getLayer(id)?.type;
      const properties = type ? (OPACITY_PROPERTIES[type] ?? []) : [];
      entry.baseOpacity.set(
        id,
        Object.fromEntries(
          properties.map((property) => [property, this.map.getPaintProperty(id, property as never)]),
        ),
      );
    }
  }

  private applyOpacity(entry: LayerEntry, opacity: number): void {
    for (const [id, base] of entry.baseOpacity) {
      if (!this.map.getLayer(id)) continue;
      for (const [property, value] of Object.entries(base)) {
        this.map.setPaintProperty(id, property as never, combineOpacity(value, opacity) as never);
      }
    }
  }
}
