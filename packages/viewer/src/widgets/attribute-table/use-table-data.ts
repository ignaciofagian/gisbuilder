import type { Layer } from '@ignaciofagian/gisbuilder-config';
import { useCallback, useEffect, useState } from 'react';
import { useWidgetTranslation } from '@/core/i18n';
import { errorMessage, isAbortError } from '@/lib/async';
import { loadTable, type LoadedTable } from './load-features';

export type TableDataState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; table: LoadedTable }
  | { status: 'error'; error: string };

/**
 * Loaded tables per layer config (a removed and re-added layer is a new
 * config, so it is loaded again). Shared by every table instance.
 */
const cache = new WeakMap<Layer, { maxFeatures: number; table: LoadedTable }>();

function cachedTable(layer: Layer, maxFeatures: number): LoadedTable | undefined {
  const entry = cache.get(layer);
  return entry && entry.maxFeatures === maxFeatures ? entry.table : undefined;
}

interface LoadResult {
  layer: Layer;
  generation: number;
  error: string;
}

/** Loads the rows of the selected layer; `reload` refetches them. */
export function useTableData(
  layer: Layer | undefined,
  maxFeatures: number,
): { state: TableDataState; reload: () => void } {
  const { t } = useWidgetTranslation();
  const [generation, setGeneration] = useState(0);
  // Bumped when a load finishes, so the render picks up the cache.
  const [, setLoaded] = useState(0);
  const [failure, setFailure] = useState<LoadResult | null>(null);

  useEffect(() => {
    if (!layer || cachedTable(layer, maxFeatures)) return;
    const request = new AbortController();
    loadTable(layer, maxFeatures, request.signal, t)
      .then((table) => {
        cache.set(layer, { maxFeatures, table });
        setLoaded((value) => value + 1);
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) setFailure({ layer, generation, error: errorMessage(error) });
      });
    return () => request.abort();
  }, [layer, maxFeatures, generation, t]);

  const reload = useCallback(() => {
    if (layer) cache.delete(layer);
    setGeneration((value) => value + 1);
  }, [layer]);

  let state: TableDataState;
  const table = layer ? cachedTable(layer, maxFeatures) : undefined;
  if (!layer) state = { status: 'idle' };
  else if (table) state = { status: 'ready', table };
  else if (failure?.layer === layer && failure.generation === generation)
    state = { status: 'error', error: failure.error };
  else state = { status: 'loading' };

  return { state, reload };
}
