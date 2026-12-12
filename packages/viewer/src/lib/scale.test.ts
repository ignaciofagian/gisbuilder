import { describe, expect, it } from 'vitest';
import { isInScaleRange, isInZoomRange, scaleRangeToZoomRange, scaleToZoom, zoomToScale } from './scale';

describe('scale', () => {
  it('converts between ArcGIS scales and MapLibre zooms', () => {
    expect(zoomToScale(0)).toBeCloseTo(295_828_763.8, 0);
    expect(scaleToZoom(zoomToScale(12.5))).toBeCloseTo(12.5, 6);
    // ArcGIS level 10 (1:577,790.55) is MapLibre zoom 9.
    expect(scaleToZoom(577_790.554_289)).toBeCloseTo(9, 4);
  });

  it('maps scale ranges to zoom ranges, 0 meaning no limit', () => {
    expect(scaleRangeToZoomRange(0, 0)).toEqual({});
    const range = scaleRangeToZoomRange(64_000, 1_000);
    expect(range.minZoom).toBeCloseTo(scaleToZoom(64_000), 6);
    expect(range.maxZoom).toBeCloseTo(scaleToZoom(1_000), 6);
  });

  it('tells whether a zoom is inside a scale or zoom range', () => {
    const zoom = scaleToZoom(50_000);
    expect(isInScaleRange(zoom, { minScale: 64_000, maxScale: 0 })).toBe(true);
    expect(isInScaleRange(zoom, { minScale: 24_000 })).toBe(false);
    expect(isInScaleRange(zoom, { maxScale: 100_000 })).toBe(false);
    expect(isInZoomRange(5, { minZoom: 6 })).toBe(false);
    expect(isInZoomRange(5, { maxZoom: 5 })).toBe(false);
    expect(isInZoomRange(5, {})).toBe(true);
  });
});
