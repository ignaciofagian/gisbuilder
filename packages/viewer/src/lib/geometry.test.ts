import type { Feature, FeatureCollection } from 'geojson';
import { describe, expect, it } from 'vitest';
import { boundsOf } from './geometry';

const feature = (geometry: Feature['geometry']): Feature => ({ type: 'Feature', geometry, properties: {} });

describe('boundsOf', () => {
  it('covers every coordinate of mixed geometries', () => {
    const data: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        feature({ type: 'Point', coordinates: [-58.4, -34.6] }),
        feature({
          type: 'MultiPolygon',
          coordinates: [
            [
              [
                [-60, -35],
                [-59, -35],
                [-59, -33],
                [-60, -35],
              ],
            ],
          ],
        }),
        feature({
          type: 'GeometryCollection',
          geometries: [
            {
              type: 'LineString',
              coordinates: [
                [-57, -36],
                [-56.5, -34],
              ],
            },
          ],
        }),
      ],
    };
    expect(boundsOf(data)).toEqual([-60, -36, -56.5, -33]);
  });

  it('returns a degenerate box for a single point', () => {
    expect(boundsOf(feature({ type: 'Point', coordinates: [10, 20] }))).toEqual([10, 20, 10, 20]);
  });

  it('returns null without coordinates', () => {
    expect(boundsOf(feature(null as unknown as Feature['geometry']))).toBeNull();
    expect(boundsOf({ type: 'FeatureCollection', features: [] })).toBeNull();
    expect(boundsOf(feature({ type: 'LineString', coordinates: [] }))).toBeNull();
  });
});
