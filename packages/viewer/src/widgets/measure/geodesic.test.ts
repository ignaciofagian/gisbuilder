import { describe, expect, it } from 'vitest';
import { distance, pathLength, polygonArea, ringArea } from './geodesic';

// Expected values were produced by @turf/length and @turf/area 7.5, which this module replaced.
describe('geodesic measurements', () => {
  it('measures a path across continents', () => {
    const path = [
      [-58.3816, -34.6037],
      [-56.1645, -34.9011],
      [-70.6693, -33.4489],
      [2.3522, 48.8566],
    ];
    expect(pathLength(path)).toBeCloseTo(13196959.0344, 3);
  });

  it('gives zero for a single point and for identical points', () => {
    expect(pathLength([[10, 20]])).toBe(0);
    expect(distance([10, 20], [10, 20])).toBe(0);
  });

  it('measures one degree of longitude on the equator', () => {
    expect(distance([0, 0], [1, 0])).toBeCloseTo(111195.08, 1);
  });

  it('subtracts holes from the area', () => {
    const rings = [
      [
        [-60, -35],
        [-59, -35],
        [-59, -34],
        [-60, -34],
        [-60, -35],
      ],
      [
        [-59.6, -34.6],
        [-59.4, -34.6],
        [-59.4, -34.4],
        [-59.6, -34.6],
      ],
    ];
    expect(polygonArea(rings)).toBeCloseTo(9985856381.67, 0);
  });

  it('measures a large area regardless of winding', () => {
    const ring = [
      [-125, 49],
      [-67, 49],
      [-67, 25],
      [-125, 25],
      [-125, 49],
    ];
    expect(ringArea(ring) / 13645180768958.404).toBeCloseTo(1, 12);
    expect(ringArea([...ring].reverse())).toBeCloseTo(ringArea(ring), 0);
  });

  it('gives zero for degenerate rings', () => {
    expect(ringArea([])).toBe(0);
    expect(
      ringArea([
        [0, 0],
        [1, 1],
        [0, 0],
      ]),
    ).toBe(0);
    expect(polygonArea([])).toBe(0);
  });
});
