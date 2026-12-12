import type { Feature, FeatureCollection } from 'geojson';

export type FeatureKey = string | number;

/**
 * Gives every feature a unique integer id, which MapLibre exposes on
 * rendered features so a clicked feature can be found again in the data.
 * Returns the same collection when every feature already has a unique id.
 */
export function ensureFeatureIds(collection: FeatureCollection): FeatureCollection {
  const seen = new Set<number>();
  const valid = collection.features.every((feature) => {
    // MapLibre only keeps integer ids on rendered features.
    if (!Number.isInteger(feature.id) || seen.has(feature.id as number)) return false;
    seen.add(feature.id as number);
    return true;
  });
  if (valid) return collection;
  let next = 1;
  return {
    ...collection,
    features: collection.features.map((feature) => ({ ...feature, id: next++ })),
  };
}

/** Next free numeric id of a collection. */
export function nextFeatureId(collection: FeatureCollection): number {
  return (
    collection.features.reduce(
      (max, feature) => (typeof feature.id === 'number' ? Math.max(max, feature.id) : max),
      0,
    ) + 1
  );
}

export function findFeature(collection: FeatureCollection, id: FeatureKey): Feature | undefined {
  return collection.features.find((feature) => feature.id === id);
}

/** Replaces the feature with the same id, or appends it. */
export function upsertFeature(collection: FeatureCollection, feature: Feature): FeatureCollection {
  const index = collection.features.findIndex((candidate) => candidate.id === feature.id);
  const features = index < 0 ? [...collection.features, feature] : collection.features.with(index, feature);
  return { ...collection, features };
}

export function removeFeature(collection: FeatureCollection, id: FeatureKey): FeatureCollection {
  return { ...collection, features: collection.features.filter((feature) => feature.id !== id) };
}
