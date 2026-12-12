import { describe, expect, it } from 'vitest';
import { parseCssColor, toHexColor } from './css-color';
import { parseGeoJson, toFeatureCollection } from './geojson';
import { uniqueLayerId } from './ids';

describe('uniqueLayerId', () => {
  it('sanitizes text into a valid id', () => {
    expect(uniqueLayerId('added-My Data (2024)!', [])).toBe('added-My-Data-2024');
  });

  it('appends a counter when the id is taken', () => {
    expect(uniqueLayerId('roads', ['roads', 'roads-2'])).toBe('roads-3');
  });

  it('falls back to "layer" for empty names', () => {
    expect(uniqueLayerId('***', [])).toBe('layer');
  });
});

describe('toFeatureCollection', () => {
  it('wraps a bare geometry and a single feature', () => {
    expect(toFeatureCollection({ type: 'Point', coordinates: [1, 2] }).features).toHaveLength(1);
    expect(
      toFeatureCollection({ type: 'Feature', geometry: null, properties: { a: 1 } }).features[0]?.properties,
    ).toEqual({
      a: 1,
    });
  });

  it('rejects content that is not GeoJSON', () => {
    expect(() => toFeatureCollection({ hello: 'world' })).toThrow(/not valid GeoJSON/);
    expect(() => parseGeoJson('{oops')).toThrow(/not valid JSON/);
  });
});

describe('parseCssColor', () => {
  it('parses hex and rgb colors', () => {
    expect(parseCssColor('#f80')).toEqual({ r: 255, g: 136, b: 0, a: 1 });
    expect(parseCssColor('#11223380')?.a).toBeCloseTo(0.5, 1);
    expect(parseCssColor('rgba(10, 20, 30, 0.25)')).toEqual({ r: 10, g: 20, b: 30, a: 0.25 });
    expect(parseCssColor('transparent')?.a).toBe(0);
  });

  it('formats colors as hex', () => {
    expect(toHexColor({ r: 255, g: 136, b: 0, a: 1 })).toBe('#ff8800');
  });
});
