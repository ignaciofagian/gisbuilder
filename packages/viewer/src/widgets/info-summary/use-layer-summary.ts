import type { Feature } from 'geojson';
import { useEffect, useEffectEvent, useState } from 'react';
import { useRuntimeWhere } from '@/core/layers/use-runtime-where';
import type { FieldInfo } from '@/lib/arcgis-rest';
import { errorMessage, isAbortError } from '@/lib/async';
import type { BoundingBox } from '@/lib/geometry';
import {
  countLayerFeatures,
  queryLayerFeatures,
  type FeatureQueryResult,
  type LayerTarget,
} from '@/lib/layer-features';

interface RequestState<T> {
  value?: T;
  error?: string;
  loading: boolean;
}

/**
 * Runs `run` whenever `key` changes (nothing while it is `null`). Changing
 * the key aborts the previous request, so a slow answer for an old key never
 * replaces a newer one; the last answer stays available while the next loads.
 */
function useKeyedRequest<T>(key: string | null, run: (signal: AbortSignal) => Promise<T>): RequestState<T> {
  const [settled, setSettled] = useState<{ key: string; value?: T; error?: string } | null>(null);
  const start = useEffectEvent(run);

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    start(controller.signal).then(
      (value) => setSettled({ key, value }),
      (caught: unknown) => {
        if (!isAbortError(caught)) setSettled({ key, error: errorMessage(caught) });
      },
    );
    return () => controller.abort();
  }, [key]);

  if (key === null) return { loading: false };
  const current = settled?.key === key;
  return {
    loading: !current,
    ...(settled?.value !== undefined ? { value: settled.value } : {}),
    ...(current && settled.error ? { error: settled.error } : {}),
  };
}

export interface LayerSummaryRequest {
  /** Query the layer at all (it is drawn and the panel is open). */
  active: boolean;
  /** Also fetch the features to list them. */
  listFeatures: boolean;
  /** Area the features are counted in; the whole layer when `null`. */
  bbox: BoundingBox | null;
  maxFeatures: number;
  /** Field the listed features are sorted by. */
  orderBy?: string;
  /** Changes to re-query with the same extent (periodic refresh). */
  refreshKey: number;
}

export interface LayerSummaryState {
  count?: number;
  features?: Feature[];
  fields?: FieldInfo[];
  loading: boolean;
  error?: string;
}

/**
 * Counts (and, while listed, fetches) the features of a layer in the query
 * extent, again whenever the extent changes or a refresh is due.
 */
export function useLayerSummary(target: LayerTarget, request: LayerSummaryRequest): LayerSummaryState {
  const { active, listFeatures, bbox, maxFeatures, orderBy, refreshKey } = request;
  // Counts what the map shows: the filters other widgets put on the layer apply too.
  const where = useRuntimeWhere(target.layer, target.sublayer) ?? '1=1';
  const spatial = bbox ? { bbox } : {};
  const key = active
    ? JSON.stringify([target.layer.id, target.sublayer ?? null, bbox, refreshKey, where])
    : null;

  const count = useKeyedRequest<number>(key, (signal) =>
    countLayerFeatures(target, { where, ...spatial }, signal),
  );
  const listing = useKeyedRequest<FeatureQueryResult>(
    key !== null && listFeatures ? `${key}|${maxFeatures}|${orderBy ?? ''}` : null,
    (signal) =>
      queryLayerFeatures(
        target,
        {
          where,
          outFields: ['*'],
          maxFeatures,
          ...(orderBy ? { orderBy } : {}),
          ...(bbox ? { spatial: { type: 'extent', bbox } } : {}),
        },
        signal,
      ),
  );

  const error = count.error ?? listing.error;
  return {
    loading: count.loading || listing.loading,
    ...(count.value !== undefined ? { count: count.value } : {}),
    ...(listFeatures && listing.value ? { features: listing.value.features } : {}),
    ...(listFeatures && listing.value?.fields ? { fields: listing.value.fields } : {}),
    ...(error ? { error } : {}),
  };
}
