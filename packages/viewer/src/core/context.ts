import type { AppConfig, Layer } from '@ignaciofagian/gisbuilder-config';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { MapController } from './map/map-controller';
import type { FeatureSelection, ViewerState, ViewerStore } from './store/viewer-store';
import type { WidgetRegistry } from './widgets/registry';
import type { LayerAdapterRegistry } from './layers/registry';

export interface ViewerContextValue {
  config: AppConfig;
  store: ViewerStore;
  widgets: WidgetRegistry;
  layerAdapters: LayerAdapterRegistry;
}

export const ViewerContext = createContext<ViewerContextValue | null>(null);
export const MapControllerContext = createContext<MapController | null>(null);

export function useViewerContext(): ViewerContextValue {
  const context = useContext(ViewerContext);
  if (!context) throw new Error('useViewerContext must be used inside <ViewerProvider>');
  return context;
}

export function useAppConfig(): AppConfig {
  return useViewerContext().config;
}

/** Subscribes to a slice of the viewer state. Use `useShallow` for object/array selectors. */
export function useViewerStore<T>(selector: (state: ViewerState) => T): T {
  return useStore(useViewerContext().store, selector);
}

/**
 * Every layer of the viewer in drawing order (bottom to top): the app config
 * layers followed by the layers added at runtime. Prefer it over
 * `useAppConfig().layers` so runtime layers (e.g. added data) are included.
 */
export function useLayers(): readonly Layer[] {
  return useViewerStore((state) => state.layerConfigs);
}

/** Ids of the layers added at runtime, in the order they were added. */
export function useRuntimeLayerIds(): readonly string[] {
  return useViewerStore((state) => state.runtimeLayerIds);
}

/**
 * Selected features per layer id (set by the select widget). Keys are GeoJSON
 * feature ids, or feature indexes for features without an id.
 */
export function useFeatureSelection(): FeatureSelection {
  return useViewerStore((state) => state.selection);
}

/** The map engine. Only available to components rendered once the map is ready (all widgets are). */
export function useMapController(): MapController {
  const controller = useContext(MapControllerContext);
  if (!controller) throw new Error('useMapController must be used once the map is ready');
  return controller;
}

export function useMap(): MapLibreMap {
  return useMapController().map;
}
