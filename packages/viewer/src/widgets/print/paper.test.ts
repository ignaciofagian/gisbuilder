import { describe, expect, it } from 'vitest';
import {
  computePageLayout,
  fileNameFor,
  fitZoom,
  metersPerCssPixel,
  mmToPixels,
  niceScaleLength,
  pageSizeMm,
  roundScale,
  scaleDenominator,
} from './paper';

describe('paper', () => {
  it('swaps dimensions for landscape', () => {
    expect(pageSizeMm('a4', 'portrait')).toEqual({ width: 210, height: 297 });
    expect(pageSizeMm('a4', 'landscape')).toEqual({ width: 297, height: 210 });
  });

  it('converts millimeters to pixels', () => {
    expect(mmToPixels(25.4, 300)).toBe(300);
  });

  it('lays out map, legend and footer inside the margins', () => {
    const layout = computePageLayout('a4', 'landscape', true);
    expect(layout.legend).not.toBeNull();
    expect(layout.map.x + layout.map.width).toBeLessThan(layout.legend!.x);
    expect(layout.legend!.x + layout.legend!.width).toBeCloseTo(287);
    expect(layout.footer.y + layout.footer.height).toBeCloseTo(200);
    expect(computePageLayout('a4', 'landscape', false).map.width).toBeCloseTo(277);
  });
});

describe('scale', () => {
  it('computes ground resolution', () => {
    expect(metersPerCssPixel(0, 0)).toBeCloseTo(78_271.5, 0);
    expect(metersPerCssPixel(60, 1)).toBeCloseTo(78_271.5 / 4, 0);
  });

  it('computes and rounds scale denominators', () => {
    expect(scaleDenominator(10_000, 200)).toBe(50_000);
    expect(roundScale(23_817)).toBe(24_000);
    expect(roundScale(1_234_567)).toBe(1_200_000);
  });

  it('picks round scale bar lengths', () => {
    expect(niceScaleLength(870)).toBe(500);
    expect(niceScaleLength(2400)).toBe(2000);
    expect(niceScaleLength(99)).toBe(50);
  });

  it('zooms out so the printed area contains the screen extent', () => {
    expect(fitZoom(10, { width: 1000, height: 500 }, { width: 500, height: 500 })).toBe(9);
    expect(fitZoom(10, { width: 500, height: 500 }, { width: 1000, height: 1000 })).toBe(11);
  });

  it('makes file names', () => {
    expect(fileNameFor('Ñandú map / 2024', 'pdf')).toBe('nandu-map-2024.pdf');
    expect(fileNameFor('', 'png')).toBe('map.png');
  });
});
