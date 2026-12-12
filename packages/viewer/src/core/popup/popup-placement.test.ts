import { describe, expect, it } from 'vitest';
import { findFreeShift, POPUP_MARGIN, tallestFreeHeight, type CoverageGrid } from './popup-placement';

const CELL = 10;

/** A grid from rows of `.` (free) and `#` (covered). */
function grid(...rows: string[]): CoverageGrid {
  return {
    cols: rows[0]!.length,
    rows: rows.length,
    cell: CELL,
    covered: rows.flatMap((row) => [...row].map((char) => char === '#')),
  };
}

const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });

describe('findFreeShift', () => {
  const open = grid(
    '##########', // a header bar across the top
    '..........',
    '..........',
    '..........',
    '......####', // a floating window on the right
    '......####',
  );

  it('keeps a popup that is already free', () => {
    expect(findFreeShift(open, box(10 + POPUP_MARGIN, 10 + POPUP_MARGIN, 20, 10))).toEqual({ dx: 0, dy: 0 });
  });

  it('moves a popup out from under a bar with the smallest shift', () => {
    // Opens partly under the header: it only needs to come down.
    const shift = findFreeShift(open, box(20, 2, 20, 10));
    expect(shift.dx).toBe(0);
    expect(shift.dy).toBeGreaterThan(0);
    expect(shift.dy).toBeLessThanOrEqual(20);
  });

  it('moves a popup out from under a floating window', () => {
    const shift = findFreeShift(open, box(70, 42, 20, 10));
    // Left, up, or both: anywhere off the window.
    const moved = box(70 + shift.dx, 42 + shift.dy, 20, 10);
    expect(moved.left + moved.width <= 60 || moved.top + moved.height <= 40).toBe(true);
  });

  it('settles for the least covered spot when nothing is free', () => {
    // Too big for the only free corner: it moves to cover as little as possible.
    const crowded = grid('..##########', '..##########', '############');
    const shift = findFreeShift(crowded, box(80, 0, 20, 10));
    expect(shift.dx).toBeLessThan(0);
  });
});

describe('tallestFreeHeight', () => {
  it('measures the tallest free run in any column', () => {
    expect(tallestFreeHeight(grid('#.#', '#..', '...', '#.#'))).toBe(4 * CELL);
    expect(tallestFreeHeight(grid('##', '##'))).toBe(0);
  });
});
