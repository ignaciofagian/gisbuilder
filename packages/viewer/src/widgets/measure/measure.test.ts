import { describe, expect, it } from 'vitest';
import { measureGeometry } from './measurement';
import { areaValue, distanceValue, formatArea, formatDistance } from './units';

describe('distance units', () => {
  it('switches from meters to kilometers', () => {
    expect(distanceValue(999, 'metric')).toEqual({ value: 999, unit: 'm' });
    expect(distanceValue(1500, 'metric')).toEqual({ value: 1.5, unit: 'km' });
  });

  it('switches from feet to miles', () => {
    expect(distanceValue(100, 'imperial').unit).toBe('ft');
    expect(distanceValue(1609.344, 'imperial')).toEqual({ value: 1, unit: 'mi' });
  });

  it('formats with fewer decimals for larger values', () => {
    expect(formatDistance(1234.5, 'metric', 'en-US')).toBe('1.235 km');
    expect(formatDistance(12_345, 'metric', 'en-US')).toBe('12.35 km');
    expect(formatDistance(123_456, 'metric', 'en-US')).toBe('123.5 km');
    expect(formatDistance(1_234_567, 'metric', 'en-US')).toBe('1,235 km');
  });
});

describe('area units', () => {
  it('uses m², ha and km²', () => {
    expect(areaValue(500, 'metric').unit).toBe('m²');
    expect(areaValue(50_000, 'metric')).toEqual({ value: 5, unit: 'ha' });
    expect(areaValue(5_000_000, 'metric')).toEqual({ value: 5, unit: 'km²' });
  });

  it('uses ft², acres and mi²', () => {
    expect(areaValue(100, 'imperial').unit).toBe('ft²');
    expect(areaValue(4046.8564224, 'imperial')).toEqual({ value: expect.closeTo(1, 6), unit: 'ac' });
    expect(formatArea(2_589_988.110336, 'imperial', 'en-US')).toBe('1 mi²');
  });
});

describe('measureGeometry', () => {
  it('measures a line along the equator', () => {
    const result = measureGeometry({
      type: 'LineString',
      coordinates: [
        [0, 0],
        [1, 0],
      ],
    });
    expect(result?.tool).toBe('distance');
    if (result?.tool !== 'distance') return;
    expect(result.meters).toBeGreaterThan(111_000);
    expect(result.meters).toBeLessThan(111_400);
    expect(result.anchor).toEqual([1, 0]);
  });

  it('measures an area with its perimeter', () => {
    const result = measureGeometry({
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [0.01, 0],
          [0.01, 0.01],
          [0, 0.01],
          [0, 0],
        ],
      ],
    });
    expect(result?.tool).toBe('area');
    if (result?.tool !== 'area') return;
    expect(result.squareMeters).toBeGreaterThan(1_200_000);
    expect(result.perimeterMeters).toBeGreaterThan(4_400);
    expect(result.anchor).toEqual([0.005, 0.005]);
  });

  it('needs at least two vertices', () => {
    expect(measureGeometry({ type: 'LineString', coordinates: [[0, 0]] })).toBeNull();
  });
});
