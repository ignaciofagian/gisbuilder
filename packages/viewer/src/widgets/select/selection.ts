import { booleanIntersects } from '@turf/boolean-intersects';
import type { Feature, Geometry } from 'geojson';
import type { FeatureKey } from '@/core/store/viewer-store';

export type SelectionMode = 'new' | 'add' | 'remove';

/** The key of a feature in the shared selection: its GeoJSON id, or its index in the layer data. */
export function featureKey(feature: Feature, index: number): FeatureKey {
  return feature.id ?? index;
}

/** Combines the current selection of a layer with newly hit features. Keeps the current order. */
export function applySelection(
  current: readonly FeatureKey[],
  hits: readonly FeatureKey[],
  mode: SelectionMode,
): FeatureKey[] {
  switch (mode) {
    case 'new':
      return [...new Set(hits)];
    case 'add': {
      const merged = new Set(current);
      for (const key of hits) merged.add(key);
      return [...merged];
    }
    case 'remove': {
      const removed = new Set(hits);
      return current.filter((key) => !removed.has(key));
    }
  }
}

/** Keys of the features that intersect an area. Features without (valid) geometry never match. */
export function intersectingKeys(features: readonly Feature[], area: Geometry): FeatureKey[] {
  const keys: FeatureKey[] = [];
  features.forEach((feature, index) => {
    if (!feature.geometry) return;
    try {
      if (booleanIntersects(feature, area)) keys.push(featureKey(feature, index));
    } catch {
      // Invalid geometries cannot be selected.
    }
  });
  return keys;
}

/** The features of a layer whose keys are selected, in data order. */
export function selectedFeatures(features: readonly Feature[], keys: readonly FeatureKey[]): Feature[] {
  const wanted = new Set(keys);
  return features.filter((feature, index) => wanted.has(featureKey(feature, index)));
}
