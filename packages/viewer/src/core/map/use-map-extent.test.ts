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
    expect(viewExtent(bounds(170, 0, 190, 10))).toEqual([-180, 0, 180, 10]);
  });
});
