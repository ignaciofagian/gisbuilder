import type { Layer } from '@ignaciofagian/gisbuilder-config';

/** The layers known to the viewer, in drawing order (bottom to top). */
export interface LayerList {
  /** Config layers first, then runtime layers in the order they were added. */
  readonly layers: readonly Layer[];
  /** Ids of the layers added at runtime. Only these can be removed. */
  readonly runtimeLayerIds: readonly string[];
}

/**
 * Appends a runtime layer on top of every other layer.
 * Throws when the id is already used, as ids address layers everywhere.
 */
export function appendRuntimeLayer(list: LayerList, layer: Layer): LayerList {
  if (list.layers.some((existing) => existing.id === layer.id)) {
    throw new Error(`A layer with id "${layer.id}" already exists`);
  }
  return { layers: [...list.layers, layer], runtimeLayerIds: [...list.runtimeLayerIds, layer.id] };
}

/** Removes a runtime layer. Config layers are never removed; the list is returned unchanged. */
export function removeRuntimeLayer(list: LayerList, layerId: string): LayerList {
  if (!list.runtimeLayerIds.includes(layerId)) return list;
  return {
    layers: list.layers.filter((layer) => layer.id !== layerId),
    runtimeLayerIds: list.runtimeLayerIds.filter((id) => id !== layerId),
  };
}
