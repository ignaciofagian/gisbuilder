import type { Feature, Polygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { applySelection, featureKey, intersectingKeys, selectedFeatures } from './selection';

const point = (x: number, y: number, id?: string | number): Feature => ({
  type: 'Feature',
  ...(id !== undefined ? { id } : {}),
  geometry: { type: 'Point', coordinates: [x, y] },
  properties: {},
});

const square: Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
  ],
};

describe('applySelection', () => {
  it('replaces the selection in "new" mode, without duplicates', () => {
    expect(applySelection([1, 2], [3, 3, 4], 'new')).toEqual([3, 4]);
  });

  it('adds hits after the current selection in "add" mode', () => {
    expect(applySelection([1, 2], [2, 3], 'add')).toEqual([1, 2, 3]);
  });

  it('removes hits in "remove" mode', () => {
    expect(applySelection([1, 2, 3], [2, 9], 'remove')).toEqual([1, 3]);
    expect(applySelection([], [1], 'remove')).toEqual([]);
  });

  it('treats string and number keys as different', () => {
    expect(applySelection([1], ['1'], 'add')).toEqual([1, '1']);
  });
});

describe('feature keys', () => {
  it('uses the GeoJSON id, or the index when there is none', () => {
    expect(featureKey(point(0, 0, 'a'), 5)).toBe('a');
    expect(featureKey(point(0, 0), 5)).toBe(5);
  });

  it('finds the features intersecting an area and returns them by key', () => {
    const features = [
      point(5, 5, 'in'),
      point(20, 20, 'out'),
      point(10, 10),
      { ...point(1, 1), geometry: null } as unknown as Feature,
    ];
    const keys = intersectingKeys(features, square);
    expect(keys).toEqual(['in', 2]);
    expect(selectedFeatures(features, keys)).toEqual([features[0], features[2]]);
  });
});
