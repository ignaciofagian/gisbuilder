import { describe, expect, it } from 'vitest';
import {
  CASCADE_STEP,
  MAX_CASCADE_OFFSET,
  assignPanelSlots,
  cascadeOffset,
  clampPanelSize,
  tilePosition,
} from './panel-placement';

describe('assignPanelSlots', () => {
  it('gives slots in opening order', () => {
    expect([...assignPanelSlots(new Map(), ['a', 'b', 'c'])]).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
  });

  it('keeps the slot of a panel brought to the front and returns the same map', () => {
    const slots = assignPanelSlots(new Map(), ['a', 'b']);
    expect(assignPanelSlots(slots, ['b', 'a'])).toBe(slots);
  });

  it('frees the slot of a closed panel for the next one', () => {
    const slots = assignPanelSlots(new Map(), ['a', 'b', 'c']);
    const closed = assignPanelSlots(slots, ['a', 'c']);
    expect(Object.fromEntries(closed)).toEqual({ a: 0, c: 2 });
    expect(Object.fromEntries(assignPanelSlots(closed, ['a', 'c', 'd']))).toEqual({ a: 0, c: 2, d: 1 });
  });
});

describe('cascadeOffset', () => {
  it('steps 10 px per panel and starts over after the cascade length', () => {
    expect(cascadeOffset(0)).toBe(0);
    expect(cascadeOffset(3)).toBe(3 * CASCADE_STEP);
    expect(cascadeOffset(9)).toBe(MAX_CASCADE_OFFSET);
    expect(cascadeOffset(10)).toBe(0);
    expect(cascadeOffset(-1)).toBe(0);
  });
});

describe('tilePosition', () => {
  const options = {
    area: { width: 1200, height: 1100 },
    size: { width: 350, height: 480 },
    origin: { left: 12, top: 60 },
    gap: 12,
  };

  it('tiles left to right from the origin', () => {
    expect(tilePosition(0, options)).toEqual({ left: 12, top: 60 });
    expect(tilePosition(1, options)).toEqual({ left: 374, top: 60 });
    expect(tilePosition(2, options)).toEqual({ left: 736, top: 60 });
  });

  it('wraps into rows when the width is full', () => {
    // 1200 - 2 * 12 fits three 350 px panels with their gaps.
    expect(tilePosition(3, options)).toEqual({ left: 12, top: 552 });
    expect(tilePosition(5, options)).toEqual({ left: 736, top: 552 });
  });

  it('starts over, shifted, when the area is full', () => {
    expect(tilePosition(6, options)).toEqual({ left: 22, top: 70 });
    expect(tilePosition(6, { ...options, bottom: 600 })).toEqual({ left: 32, top: 80 });
  });

  it('cascades from the origin when the area is not measured', () => {
    const unmeasured = { ...options, area: { width: 0, height: 0 } };
    expect(tilePosition(0, unmeasured)).toEqual({ left: 12, top: 60 });
    expect(tilePosition(2, unmeasured)).toEqual({ left: 32, top: 80 });
  });
});

describe('clampPanelSize', () => {
  const min = { width: 350, height: 480 };

  it('keeps the size between the minimum and the room left', () => {
    expect(clampPanelSize({ width: 500, height: 600 }, min, { width: 800, height: 700 })).toEqual({
      width: 500,
      height: 600,
    });
    expect(clampPanelSize({ width: 100, height: 100 }, min, { width: 800, height: 700 })).toEqual(min);
    expect(clampPanelSize({ width: 900, height: 900.4 }, min, { width: 800, height: 700 })).toEqual({
      width: 800,
      height: 700,
    });
  });

  it('lets the room win when it is smaller than the minimum', () => {
    expect(clampPanelSize({ width: 400, height: 500 }, min, { width: 300, height: 200 })).toEqual({
      width: 300,
      height: 200,
    });
  });
});
