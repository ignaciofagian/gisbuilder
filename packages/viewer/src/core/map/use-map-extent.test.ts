import { describe, expect, it } from 'vitest';
import { viewExtent } from './use-map-extent';

function bounds(west: number, south: number, east: number, north: number) {
  return { getWest: () => west, getSouth: () => south, getEast: () => east, getNorth: () => north };
}

describe('viewExtent', () => {
  it('keeps a regular view as is', () => {
    expect(viewExtent(bounds(-58, -35, -55, -33))).toEqual([-58, -35, -55, -33]);
  });

  it('widens views that wrap around the world and clamps latitudes', () => {
    expect(viewExtent(bounds(-250, -95, 200, 95))).toEqual([-180, -90, 180, 90]);
  });

  it('keeps only the visible longitudes of views crossing the antimeridian', () => {
    expect(viewExtent(bounds(170, 0, 190, 10))).toEqual([170, 0, -170, 10]);
    expect(viewExtent(bounds(-190, 48, -140, 64))).toEqual([170, 48, -140, 64]);
  });

  it('moves views in another copy of the world back between -180 and 180', () => {
    expect(viewExtent(bounds(-232, 30, -213, 46))).toEqual([128, 30, 147, 46]);
    expect(viewExtent(bounds(278, -45, 300, 5))).toEqual([-82, -45, -60, 5]);
  });
});
