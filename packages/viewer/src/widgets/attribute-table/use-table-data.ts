import type { Layer } from '@ignaciofagian/gisbuilder-config';
import { useCallback, useEffect, useState } from 'react';
import { useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { errorMessage, isAbortError } from '@/lib/async';
import { loadTableData, type TableData } from './load-features';
import { queryPage, type LoadedPage, type PageRequest } from './server-pages';
import type { TableTarget } from './table-targets';

export type TableDataState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: TableData }
  | { status: 'error'; error: string };

/**
 * Loaded data per layer config and target (a removed and re-added layer is a
 * new config, so it is loaded again). Shared by every table instance.
 */
const cache = new WeakMap<Layer, Map<string, { maxFeatures: number; where: string; data: TableData }>>();

function cachedData(target: TableTarget, maxFeatures: number, where: string): TableData | undefined {
  const entry = cache.get(target.layer)?.get(target.key);
  return entry && entry.maxFeatures === maxFeatures && entry.where === where ? entry.data : undefined;
}

function storeData(target: TableTarget, maxFeatures: number, where: string, data: TableData): void {
  let entries = cache.get(target.layer);
  if (!entries) {
    entries = new Map();
    cache.set(target.layer, entries);
  }
  entries.set(target.key, { maxFeatures, where, data });
}

interface LoadFailure {
  target: TableTarget;
  where: string;
  generation: number;
  error: string;
}

/**
 * Loads the rows of the selected target that pass `where`, the filters other
 * widgets put on the layer; `reload` refetches them.
 */
export function useTableData(
  target: TableTarget | undefined,
  maxFeatures: number,
  where = '1=1',
): { state: TableDataState; reload: () => void } {
  const { t } = useWidgetTranslation();
  const map = useMap();
  const [generation, setGeneration] = useState(0);
  // Bumped when a load finishes, so the render picks up the cache.
  const [, setLoaded] = useState(0);
  const [failure, setFailure] = useState<LoadFailure | null>(null);

  useEffect(() => {
    if (!target || cachedData(target, maxFeatures, where)) return;
    const request = new AbortController();
    loadTableData(target, maxFeatures, request.signal, t, map, where)
      .then((data) => {
        storeData(target, maxFeatures, where, data);
        setLoaded((value) => value + 1);
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) setFailure({ target, where, generation, error: errorMessage(error) });
      });
    return () => request.abort();
  }, [target, maxFeatures, where, generation, t, map]);

  const reload = useCallback(() => {
    if (target) cache.get(target.layer)?.delete(target.key);
    setGeneration((value) => value + 1);
  }, [target]);

  let state: TableDataState;
  const data = target ? cachedData(target, maxFeatures, where) : undefined;
  if (!target) state = { status: 'idle' };
  else if (data) state = { status: 'ready', data };
  else if (failure?.target === target && failure.where === where && failure.generation === generation)
    state = { status: 'error', error: failure.error };
  else state = { status: 'loading' };

  return { state, reload };
}

export type PageState =
  | { status: 'loading'; previous: LoadedPage | null }
  | { status: 'ready'; page: LoadedPage }
  | { status: 'error'; error: string };

/** Loads one page of a paged table whenever the request (page, sort, search, extent) changes. */
export function useServerPage(data: TableData | undefined, request: PageRequest): PageState {
  const [result, setResult] = useState<{ key: string; state: PageState } | null>(null);
  const source = data?.mode === 'paged' ? data.source : null;
  const key = source ? JSON.stringify([source.url, source.where, request]) : '';

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    const parsed = JSON.parse(key) as [string, string, PageRequest];
    queryPage(source, parsed[2], controller.signal).then(
      (page) => setResult({ key, state: { status: 'ready', page } }),
      (error: unknown) => {
        if (!isAbortError(error)) setResult({ key, state: { status: 'error', error: errorMessage(error) } });
      },
    );
    return () => controller.abort();
  }, [source, key]);

  if (result?.key === key) return result.state;
  const previous = result?.state.status === 'ready' ? result.state.page : null;
  return { status: 'loading', previous };
}
