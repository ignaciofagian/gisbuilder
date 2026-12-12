import { describe, expect, it } from 'vitest';
import { positionFromKey, positionFromPointer, swipeClipPath } from './swipe-math';

describe('swipeClipPath', () => {
  it('keeps the start (left) side of a vertical divider', () => {
    expect(swipeClipPath('vertical', 0.3, 'start')).toBe('inset(0 70% 0 0)');
  });

  it('keeps the end (right) side of a vertical divider', () => {
    expect(swipeClipPath('vertical', 0.3, 'end')).toBe('inset(0 0 0 30%)');
  });

  it('keeps the top or bottom side of a horizontal divider', () => {
    expect(swipeClipPath('horizontal', 0.25, 'start')).toBe('inset(0 0 75% 0)');
    expect(swipeClipPath('horizontal', 0.25, 'end')).toBe('inset(25% 0 0 0)');
  });

  it('clamps positions outside the map', () => {
    expect(swipeClipPath('vertical', -1, 'start')).toBe('inset(0 100% 0 0)');
    expect(swipeClipPath('vertical', 2, 'end')).toBe('inset(0 0 0 100%)');
  });

  it('avoids floating point noise', () => {
    expect(swipeClipPath('vertical', 0.1 + 0.2, 'end')).toBe('inset(0 0 0 30%)');
  });
});

describe('positionFromPointer', () => {
  const box = { left: 100, top: 50, width: 400, height: 200 };

  it('measures along the axis of the divider', () => {
    expect(positionFromPointer('vertical', { x: 200, y: 0 }, box)).toBe(0.25);
    expect(positionFromPointer('horizontal', { x: 0, y: 200 }, box)).toBe(0.75);
  });

  it('clamps to the map and survives empty boxes', () => {
    expect(positionFromPointer('vertical', { x: 0, y: 0 }, box)).toBe(0);
    expect(positionFromPointer('vertical', { x: 900, y: 0 }, box)).toBe(1);
    expect(positionFromPointer('horizontal', { x: 0, y: 0 }, { ...box, height: 0 })).toBe(0.5);
  });
});

describe('positionFromKey', () => {
  it('moves by small and large steps', () => {
    expect(positionFromKey(0.5, 'ArrowRight')).toBeCloseTo(0.51);
    expect(positionFromKey(0.5, 'ArrowLeft', true)).toBeCloseTo(0.4);
    expect(positionFromKey(0.5, 'PageDown')).toBeCloseTo(0.6);
  });

  it('jumps to the edges and clamps', () => {
    expect(positionFromKey(0.5, 'Home')).toBe(0);
    expect(positionFromKey(0.5, 'End')).toBe(1);
    expect(positionFromKey(0.995, 'ArrowRight')).toBe(1);
  });

  it('ignores other keys', () => {
    expect(positionFromKey(0.5, 'Enter')).toBeNull();
  });
});
