import type { Feature, FeatureCollection } from 'geojson';
import { describe, expect, it } from 'vitest';
import { insidePolygon, labelPoints, pointInside } from './label-points';

const square = (x: number, y: number, size: number) => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
  [x, y],
];

const collection = (...features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });

describe('label points', () => {
  it('labels a multipolygon once, inside its largest part', () => {
    const result = labelPoints(
      collection({
        type: 'Feature',
        properties: { NAME: 'Country' },
        geometry: {
          type: 'MultiPolygon',
          coordinates: [[square(0, 0, 1)], [square(10, 10, 4)], [square(20, 0, 1)]],
        },
      }),
    );
    expect(result.features).toHaveLength(1);
    expect(result.features[0]!.properties).toEqual({ NAME: 'Country' });
    expect(result.features[0]!.geometry).toEqual({ type: 'Point', coordinates: [12, 12] });
  });

  it('keeps the label inside concave polygons', () => {
    // A "U" shape: its centroid falls in the gap between the arms.
    const u = [
      [0, 0],
      [6, 0],
      [6, 6],
      [4, 6],
      [4, 2],
      [2, 2],
      [2, 6],
      [0, 6],
      [0, 0],
    ];
    const position = pointInside([u]);
    expect(position).not.toBeNull();
    expect(insidePolygon(position!, [u])).toBe(true);
  });

  it('keeps points and lines as they are', () => {
    const point: Feature = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Point', coordinates: [1, 2] },
    };
    const line: Feature = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      },
    };
    expect(labelPoints(collection(point, line)).features).toEqual([point, line]);
  });
});
