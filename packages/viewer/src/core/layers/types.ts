import type { Layer, LayerSourceType, Popup, SourceOfType } from '@ignaciofagian/gisbuilder-config';
import type { LngLat, Map as MapLibreMap, PointLike } from 'maplibre-gl';
import type { LayerStatus } from '../store/viewer-store';
import type { LayerFilter } from './filters';
import type { SublayerInfo } from './sublayers';

/** A config layer narrowed to a specific source type. */
export type LayerOfType<T extends LayerSourceType> = Omit<Layer, 'source'> & { source: SourceOfType<T> };

export interface LayerAdapterContext<T extends LayerSourceType> {
  map: MapLibreMap;
  layer: LayerOfType<T>;
  /** Id of the single MapLibre source an adapter is expected to create. */
  sourceId: string;
  /** Prefix every MapLibre style layer id created for this config layer must use. */
  styleLayerIdPrefix: string;
  /** Font stack for symbol layers that do not define one. */
  defaultFont: readonly string[];
  /** Style layer id to insert new layers before, preserving the config order. */
  getBeforeId: () => string | undefined;
  reportStatus: (status: LayerStatus, error?: string) => void;
  /** Aborted when the layer is removed or the viewer is destroyed. */
  signal: AbortSignal;
  /** The current runtime attribute filter (see `LayerFilter`), read whenever data is (re)loaded. */
  getFilter: () => LayerFilter | null;
}

export interface IdentifyRequest {
  lngLat: LngLat;
  point: PointLike;
  signal: AbortSignal;
}

/** A feature found at a clicked location, ready to be shown in a popup. */
export interface IdentifiedFeature {
  layerId: string;
  /** Overrides the layer title in the popup header (e.g. a map service sub-layer name). */
  sourceTitle?: string;
  properties: Record<string, unknown>;
  /** Popup definition to use. Without one, every attribute is listed. */
  popup?: Popup;
}

/** What an adapter returns after adding a layer to the map. */
export interface LayerHandle {
  /** MapLibre style layer ids owned by the config layer, bottom to top. */
  readonly styleLayerIds: readonly string[];
  /** Server-side identify for layers whose features are not queryable client side. */
  identify?: (request: IdentifyRequest) => Promise<IdentifiedFeature[]>;
  /** Reloads remote data, e.g. after the features were edited on the server. */
  refresh?: () => void;
  /** Called after the runtime attribute filter changes. Adapters without it ignore filters. */
  onFilterChange?: (filter: LayerFilter | null) => void;
  /** Called after the layer visibility changes, e.g. to lazily load data. */
  onVisibilityChange?: (visible: boolean) => void;
  /** Sub-layer tree of a map service, read from its metadata, with the sub-layers visible at start. */
  readonly sublayers?: {
    infos: readonly SublayerInfo[];
    initialVisible: readonly number[];
    /** Sub-layers drawn with the configured `sublayerDrawingInfo` instead of the service symbology. */
    customSymbology?: readonly number[];
  };
  /** Called with the visible sub-layers (own visibility of every node) whenever they change. */
  onSublayerVisibilityChange?: (visible: readonly number[]) => void;
  dispose?: () => void;
}

/**
 * Translates one layer source type into MapLibre sources and layers.
 * Register new adapters to support additional source types.
 */
export interface LayerAdapter<T extends LayerSourceType = LayerSourceType> {
  readonly type: T;
  add(context: LayerAdapterContext<T>): LayerHandle | Promise<LayerHandle>;
}
