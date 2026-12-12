import { describe, expect, it } from 'vitest';
import { clampDockHeight, MIN_DOCK_HEIGHT } from './DockDrawer';
import { mapInsetStyle, panelWidthStyle } from './map-insets';
import { clampMove } from './use-draggable';

describe('mapInsetStyle', () => {
  it('maps corners to CSS variables and skips empty values', () => {
    expect(mapInsetStyle({ 'top-left': 52.4, 'bottom-left': 0, 'bottom-right': undefined })).toEqual({
      '--map-inset-top-left': '52px',
    });
  });

  it('exposes the panel width', () => {
    expect(panelWidthStyle(340)).toEqual({ '--panel-width': '340px' });
  });
});

describe('clampMove', () => {
  const bounds = new DOMRect(0, 0, 1000, 800);
  const rect = new DOMRect(100, 100, 300, 400);

  it('moves freely inside the bounds', () => {
    expect(clampMove(rect, bounds, 50, -20)).toEqual({ x: 50, y: -20 });
  });

  it('keeps the element inside the bounds', () => {
    expect(clampMove(rect, bounds, -500, 900)).toEqual({ x: -100, y: 300 });
    expect(clampMove(rect, bounds, 900, -900)).toEqual({ x: 600, y: -100 });
  });
});

describe('clampDockHeight', () => {
  it('keeps the drawer between its minimum and 80% of the viewport', () => {
    expect(clampDockHeight(10, 1000)).toBe(MIN_DOCK_HEIGHT);
    expect(clampDockHeight(300, 1000)).toBe(300);
    expect(clampDockHeight(900, 1000)).toBe(800);
    expect(clampDockHeight(300, 100)).toBe(MIN_DOCK_HEIGHT);
  });
});
