import type { EditLayer, Layer } from '@ignaciofagian/gisbuilder-config';
import { useEffect, useState } from 'react';
import { useMapController, useViewerContext } from '@/core/context';
import { isAbortError } from '@/lib/async';
import { createEditTarget, type EditTarget } from './edit-targets';

export type EditTargetState =
  | { status: 'idle' }
  | { status: 'loading'; layerId: string }
  | { status: 'ready'; target: EditTarget }
  /** `error` is shown with `describeError`. */
  | { status: 'error'; layerId: string; error: unknown };

interface TargetResult {
  /** Identifies the request the result belongs to. */
  key: string;
  state: Extract<EditTargetState, { status: 'ready' | 'error' }>;
}

/** Prepares the chosen layer for editing (metadata, permissions, templates). */
export function useEditTarget(layer: Layer | undefined, config: EditLayer | undefined): EditTargetState {
  const controller = useMapController();
  const { store } = useViewerContext();
  const [result, setResult] = useState<TargetResult | null>(null);
  const layerId = layer?.id;
  // In-memory edits replace a GeoJSON layer config without changing what can be edited,
  // so only the layer id, a changed service URL or a changed edit config start over.
  const key = layer
    ? JSON.stringify([layer.id, layer.source.type === 'geojson' ? 'geojson' : layer.source, config ?? null])
    : '';

  useEffect(() => {
    const initial = layerId
      ? store.getState().layerConfigs.find((candidate) => candidate.id === layerId)
      : undefined;
    if (!initial) return;
    const request = new AbortController();
    createEditTarget(initial, {
      layers: controller.layers,
      currentLayer: () => store.getState().layerConfigs.find((candidate) => candidate.id === initial.id),
      config,
      signal: request.signal,
    })
      .then((target) => {
        if (!request.signal.aborted) setResult({ key, state: { status: 'ready', target } });
      })
      .catch((error: unknown) => {
        if (!isAbortError(error) && !request.signal.aborted) {
          setResult({ key, state: { status: 'error', layerId: initial.id, error } });
        }
      });
    return () => request.abort();
    // `key` covers the layer source and edit config.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, controller, store]);

  if (!layerId) return { status: 'idle' };
  if (result?.key === key) return result.state;
  return { status: 'loading', layerId };
}
