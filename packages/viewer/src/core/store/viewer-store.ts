import type { AppConfig, Layer, LayerGroup } from '@ignaciofagian/gisbuilder-config';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { LayerFilter, LayerFiltersByOwner } from '../layers/filters';
import type { SublayerInfo } from '../layers/sublayers';
import { appendRuntimeLayer, removeRuntimeLayer } from './layer-list';
import {
  closePanelInStack,
  initialOpenPanelId,
  openPanelInStack,
  setActivePanelInStack,
  togglePanelInStack,
  type OpenPanelOptions,
} from '../widgets/panel-state';

export type LayerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface LayerRuntimeState {
  /** The layer's own visibility; see `isLayerDrawn` for groups. */
  visible: boolean;
  opacity: number;
  status: LayerStatus;
  error?: string;
}

/**
 * Runtime UI state shared by the map engine and the widgets. The map engine
 * subscribes to it and applies changes to MapLibre, so widgets never need to
 * talk to MapLibre directly to toggle layers or basemaps.
 */
export interface ViewerState {
  /** Every layer config in drawing order (bottom to top): config layers, then runtime layers. */
  layerConfigs: readonly Layer[];
  /** Ids of the layers added at runtime (e.g. by the add-data widget), in the order they were added. */
  runtimeLayerIds: readonly string[];
  layers: Record<string, LayerRuntimeState>;
  activeBasemapId: string;
  activePanelId: string | null;
  /**
   * Widget id of the map tool that currently captures map clicks (e.g. measuring).
   * Click-to-identify is suspended while it is set.
   */
  activeMapToolId: string | null;
  setLayerVisibility: (layerId: string, visible: boolean) => void;
  /** The configured layer groups (static). */
  layerGroups: readonly LayerGroup[];
  /** Own visibility per group id. A layer is drawn while every group above it is visible. */
  groupVisibility: Readonly<Record<string, boolean>>;
  setGroupVisibility: (groupId: string, visible: boolean) => void;
  /**
   * Sub-layer trees of map service layers, per layer id, once the service
   * metadata is known, with the ids of the visible sub-layers (own visibility).
   */
  sublayers: Readonly<Record<string, SublayerState>>;
  /** Records a layer's sub-layer tree and initially visible sub-layers. */
  setSublayerInfos: (
    layerId: string,
    infos: readonly SublayerInfo[],
    visible: readonly number[],
    customSymbology?: readonly number[],
  ) => void;
  setVisibleSublayers: (layerId: string, visible: readonly number[]) => void;
  setLayerOpacity: (layerId: string, opacity: number) => void;
  setLayerStatus: (layerId: string, status: LayerStatus, error?: string) => void;
  /** Adds a layer on top of the others. Throws when the id is already used. */
  addRuntimeLayer: (layer: Layer) => void;
  /** Removes a runtime layer. Config layers cannot be removed. */
  removeRuntimeLayer: (layerId: string) => void;
  /** Replaces the config of an existing layer (same id), keeping its position and runtime state. */
  replaceLayerConfig: (layer: Layer) => void;
  setActiveBasemap: (basemapId: string) => void;
  setActivePanel: (widgetId: string | null) => void;
  togglePanel: (widgetId: string, options?: OpenPanelOptions) => void;
  /** Open `panel` widgets in z-order; the last one is `activePanelId`. */
  openPanelIds: string[];
  openPanel: (widgetId: string, options?: OpenPanelOptions) => void;
  closePanel: (widgetId: string) => void;
  /** Whether the bottom dock drawer (`dock` widgets) is expanded. */
  dockOpen: boolean;
  /** The `dock` widget shown in the drawer (selected tab). */
  activeDockId: string | null;
  setDockOpen: (open: boolean) => void;
  setActiveDock: (widgetId: string | null) => void;
  setActiveMapTool: (widgetId: string | null) => void;
  /** The `map-button` widget whose floating panel is open. Only one is open at a time. */
  openMapButtonId: string | null;
  setOpenMapButton: (widgetId: string | null) => void;
  /**
   * Runtime attribute filters per layer id, then per owner (e.g. a widget id).
   * The layer manager ANDs every owner's filter and applies the result.
   */
  layerFilters: Readonly<Record<string, LayerFiltersByOwner>>;
  /** Sets (or with `null` removes) the filter an owner applies to a layer. */
  setLayerFilter: (layerId: string, owner: string, filter: LayerFilter | null) => void;
  /** Selected features (select widget), shared with other widgets such as the attribute table. */
  selection: FeatureSelection;
  /** Replaces the selected features of a layer. An empty list removes the layer's entry. */
  setSelection: (layerId: string, keys: readonly FeatureKey[]) => void;
  /** Clears the selection of one layer, or of every layer. */
  clearSelection: (layerId?: string) => void;
}

export type ViewerStore = StoreApi<ViewerState>;

export interface SublayerState {
  infos: readonly SublayerInfo[];
  visible: readonly number[];
  /** Sub-layers the server draws with the configured `sublayerDrawingInfo`. */
  customSymbology?: readonly number[];
}

/** Ids of a group and the groups above it, nearest first. */
export function groupAncestry(groups: readonly LayerGroup[], groupId: string | undefined): string[] {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const chain: string[] = [];
  let current = groupId;
  while (current !== undefined && byId.has(current) && !chain.includes(current)) {
    chain.push(current);
    current = byId.get(current)?.parentId;
  }
  return chain;
}

/** Whether a layer is drawn: it is visible and so is every group above it. */
export function isLayerDrawn(
  state: Pick<ViewerState, 'layers' | 'layerConfigs' | 'layerGroups' | 'groupVisibility'>,
  layerId: string,
): boolean {
  if (!state.layers[layerId]?.visible) return false;
  const layer = state.layerConfigs.find((candidate) => candidate.id === layerId);
  return groupAncestry(state.layerGroups, layer?.groupId).every(
    (groupId) => state.groupVisibility[groupId] !== false,
  );
}

/**
 * Identifies a feature of a vector layer: its GeoJSON `id` when it has one
 * (ArcGIS feature layers use the object id), otherwise its index in the
 * layer's data.
 */
export type FeatureKey = string | number;

/** Selected features per layer id. Layers without selected features have no entry. */
export type FeatureSelection = Readonly<Record<string, readonly FeatureKey[]>>;

function initialLayerState(layer: Layer): LayerRuntimeState {
  return { visible: layer.visible, opacity: layer.opacity, status: 'idle' };
}

function mapButtonOrder(widget: AppConfig['widgets'][number]): number {
  return widget.placement.type === 'map-button' ? widget.placement.order : 0;
}

export function createViewerStore(config: AppConfig): ViewerStore {
  const initialPanelId = initialOpenPanelId(config.widgets);
  const dockWidgets = config.widgets.filter((widget) => widget.enabled && widget.placement.type === 'dock');
  const initialDock = dockWidgets.find(
    (widget) => widget.placement.type === 'dock' && widget.placement.openOnStart,
  );

  const initialMapButton = config.widgets
    .filter(
      (widget) => widget.enabled && widget.placement.type === 'map-button' && widget.placement.openOnStart,
    )
    .sort((a, b) => mapButtonOrder(a) - mapButtonOrder(b))
    .at(0);

  return createStore<ViewerState>()((set, get) => {
    const patchLayer = (layerId: string, patch: Partial<LayerRuntimeState>): void =>
      set((state) => {
        const current = state.layers[layerId];
        if (!current) return state;
        return { layers: { ...state.layers, [layerId]: { ...current, ...patch } } };
      });

    return {
      layerConfigs: config.layers,
      runtimeLayerIds: [],
      layers: Object.fromEntries(config.layers.map((layer) => [layer.id, initialLayerState(layer)])),
      activeBasemapId: config.map.activeBasemapId,
      activePanelId: initialPanelId,
      activeMapToolId: null,
      setLayerVisibility: (layerId, visible) => patchLayer(layerId, { visible }),
      layerGroups: config.layerGroups,
      groupVisibility: Object.fromEntries(config.layerGroups.map((group) => [group.id, group.visible])),
      setGroupVisibility: (groupId, visible) =>
        set((state) =>
          groupId in state.groupVisibility && state.groupVisibility[groupId] !== visible
            ? { groupVisibility: { ...state.groupVisibility, [groupId]: visible } }
            : state,
        ),
      sublayers: {},
      setSublayerInfos: (layerId, infos, visible, customSymbology) =>
        set((state) => ({
          sublayers: {
            ...state.sublayers,
            [layerId]: {
              infos,
              visible: [...visible],
              ...(customSymbology?.length ? { customSymbology } : {}),
            },
          },
        })),
      setVisibleSublayers: (layerId, visible) =>
        set((state) => {
          const current = state.sublayers[layerId];
          if (!current) return state;
          return { sublayers: { ...state.sublayers, [layerId]: { ...current, visible: [...visible] } } };
        }),
      setLayerOpacity: (layerId, opacity) =>
        patchLayer(layerId, { opacity: Math.min(1, Math.max(0, opacity)) }),
      setLayerStatus: (layerId, status, error) => patchLayer(layerId, { status, error }),
      addRuntimeLayer: (layer) => {
        const state = get();
        // Validate first so that a failing call leaves the state untouched.
        const next = appendRuntimeLayer(
          { layers: state.layerConfigs, runtimeLayerIds: state.runtimeLayerIds },
          layer,
        );
        set({
          layerConfigs: next.layers,
          runtimeLayerIds: next.runtimeLayerIds,
          layers: { ...state.layers, [layer.id]: initialLayerState(layer) },
        });
      },
      removeRuntimeLayer: (layerId) =>
        set((state) => {
          const next = removeRuntimeLayer(
            { layers: state.layerConfigs, runtimeLayerIds: state.runtimeLayerIds },
            layerId,
          );
          if (next.layers === state.layerConfigs) return state;
          const layers = Object.fromEntries(Object.entries(state.layers).filter(([id]) => id !== layerId));
          const { [layerId]: _sublayers, ...sublayers } = state.sublayers;
          // Filters and selection of the layer go with it: a layer added again later starts clean.
          const { [layerId]: _filters, ...layerFilters } = state.layerFilters;
          const { [layerId]: _selection, ...selection } = state.selection;
          return {
            layerConfigs: next.layers,
            runtimeLayerIds: next.runtimeLayerIds,
            layers,
            sublayers,
            layerFilters,
            selection,
          };
        }),
      replaceLayerConfig: (layer) =>
        set((state) => {
          const index = state.layerConfigs.findIndex((candidate) => candidate.id === layer.id);
          if (index < 0) return state;
          return { layerConfigs: state.layerConfigs.with(index, layer) };
        }),
      setActiveBasemap: (basemapId) => {
        if (config.map.basemaps.some((basemap) => basemap.id === basemapId))
          set({ activeBasemapId: basemapId });
      },
      setActivePanel: (widgetId) => set(setActivePanelInStack(widgetId)),
      togglePanel: (widgetId, options) =>
        set((state) => togglePanelInStack(state.openPanelIds, widgetId, options)),
      openPanelIds: initialPanelId ? [initialPanelId] : [],
      openPanel: (widgetId, options) =>
        set((state) => openPanelInStack(state.openPanelIds, widgetId, options)),
      closePanel: (widgetId) => set((state) => closePanelInStack(state.openPanelIds, widgetId)),
      dockOpen: initialDock !== undefined,
      activeDockId: initialDock?.id ?? dockWidgets.at(0)?.id ?? null,
      setDockOpen: (open) => set({ dockOpen: open }),
      setActiveDock: (widgetId) => set({ activeDockId: widgetId }),
      setActiveMapTool: (widgetId) => set({ activeMapToolId: widgetId }),
      openMapButtonId: initialMapButton?.id ?? null,
      setOpenMapButton: (widgetId) => set({ openMapButtonId: widgetId }),
      layerFilters: {},
      setLayerFilter: (layerId, owner, filter) =>
        set((state) => {
          const { [owner]: _previous, ...others } = state.layerFilters[layerId] ?? {};
          if (!filter && _previous === undefined) return state;
          const owners = filter ? { ...others, [owner]: filter } : others;
          const { [layerId]: _layer, ...rest } = state.layerFilters;
          return { layerFilters: Object.keys(owners).length > 0 ? { ...rest, [layerId]: owners } : rest };
        }),
      selection: {},
      setSelection: (layerId, keys) =>
        set((state) => {
          const { [layerId]: _previous, ...rest } = state.selection;
          if (keys.length === 0 && _previous === undefined) return state;
          return { selection: keys.length > 0 ? { ...rest, [layerId]: [...keys] } : rest };
        }),
      clearSelection: (layerId) =>
        set((state) => {
          if (layerId === undefined)
            return Object.keys(state.selection).length > 0 ? { selection: {} } : state;
          if (!(layerId in state.selection)) return state;
          const { [layerId]: _removed, ...rest } = state.selection;
          return { selection: rest };
        }),
    };
  });
}
