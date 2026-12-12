/**
 * Keeps a popup in the part of the map nobody covers. The layout themes float
 * chrome over the map (header bars, launchers, floating windows, map controls)
 * and MapLibre only keeps popups inside the map container, so a popup could
 * open under a window or a control. The free area is found by sampling what
 * is on top at a grid of points, which works for every theme without knowing
 * its layout.
 */

/** Grid of covered cells over the map: `covered[row * cols + col]`. */
export interface CoverageGrid {
  cols: number;
  rows: number;
  /** Cell size in pixels. */
  cell: number;
  covered: readonly boolean[];
}

/** A rectangle in pixels relative to the map container. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Margin kept between the popup and covered areas or the map edge, in pixels. */
export const POPUP_MARGIN = 8;

/**
 * The smallest move (in pixels) that puts `box` on free cells only, or the
 * move that leaves the fewest covered cells under it when nothing fits.
 * `{ dx: 0, dy: 0 }` when the box is already free.
 */
export function findFreeShift(grid: CoverageGrid, box: Box): { dx: number; dy: number } {
  const { cols, rows, cell, covered } = grid;
  // Prefix sums of covered cells, for O(1) counts over any range of cells.
  const sums = new Int32Array((cols + 1) * (rows + 1));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const index = (row + 1) * (cols + 1) + col + 1;
      sums[index] =
        (covered[row * cols + col] ? 1 : 0) +
        sums[index - 1]! +
        sums[index - (cols + 1)]! -
        sums[index - (cols + 1) - 1]!;
    }
  }
  const countCovered = (col0: number, row0: number, col1: number, row1: number): number =>
    sums[row1 * (cols + 1) + col1]! -
    sums[row0 * (cols + 1) + col1]! -
    sums[row1 * (cols + 1) + col0]! +
    sums[row0 * (cols + 1) + col0]!;

  const widthCells = Math.min(cols, Math.ceil((box.width + 2 * POPUP_MARGIN) / cell));
  const heightCells = Math.min(rows, Math.ceil((box.height + 2 * POPUP_MARGIN) / cell));
  const left = box.left - POPUP_MARGIN;
  const top = box.top - POPUP_MARGIN;

  const outerWidth = box.width + 2 * POPUP_MARGIN;
  const outerHeight = box.height + 2 * POPUP_MARGIN;
  // Inside a window of free cells, the box goes as close to where it is as the window allows.
  const placeIn = (start: number, span: number, size: number, current: number): number =>
    Math.min(Math.max(current, start), Math.max(start, start + span - size));

  let best = { dx: 0, dy: 0, covered: Number.POSITIVE_INFINITY, distance: Number.POSITIVE_INFINITY };
  for (let row0 = 0; row0 + heightCells <= rows; row0++) {
    for (let col0 = 0; col0 + widthCells <= cols; col0++) {
      const count = countCovered(col0, row0, col0 + widthCells, row0 + heightCells);
      const dx = placeIn(col0 * cell, widthCells * cell, outerWidth, left) - left;
      const dy = placeIn(row0 * cell, heightCells * cell, outerHeight, top) - top;
      const distance = Math.hypot(dx, dy);
      if (count < best.covered || (count === best.covered && distance < best.distance)) {
        best = { dx, dy, covered: count, distance };
      }
    }
  }
  if (!Number.isFinite(best.covered)) return { dx: 0, dy: 0 };
  // Already in a free spot, or no better one: stay (the grid would otherwise snap it by a few pixels).
  const current = coveredUnder(grid, { left, top, width: outerWidth, height: outerHeight });
  if (current === 0 || current <= best.covered) return { dx: 0, dy: 0 };
  return { dx: Math.round(best.dx), dy: Math.round(best.dy) };
}

/** Covered cells under a box (cells outside the grid count as covered). */
function coveredUnder(grid: CoverageGrid, box: Box): number {
  const { cols, rows, cell, covered } = grid;
  let count = 0;
  const col0 = Math.floor(box.left / cell);
  const row0 = Math.floor(box.top / cell);
  const col1 = Math.ceil((box.left + box.width) / cell);
  const row1 = Math.ceil((box.top + box.height) / cell);
  for (let row = row0; row < row1; row++) {
    for (let col = col0; col < col1; col++) {
      if (row < 0 || col < 0 || row >= rows || col >= cols || covered[row * cols + col]) count++;
    }
  }
  return count;
}

/** The tallest run of free cells in any column, in pixels: how tall a popup can be. */
export function tallestFreeHeight(grid: CoverageGrid): number {
  let tallest = 0;
  for (let col = 0; col < grid.cols; col++) {
    let run = 0;
    for (let row = 0; row < grid.rows; row++) {
      run = grid.covered[row * grid.cols + col] ? 0 : run + 1;
      tallest = Math.max(tallest, run);
    }
  }
  return tallest * grid.cell;
}

/**
 * Samples which parts of the map are covered by other elements. A point is
 * free when the element on top there is the map itself (canvas, markers) or
 * the popup being placed.
 */
export function sampleCoverage(container: HTMLElement, popup: HTMLElement, cell = 24): CoverageGrid {
  const rect = container.getBoundingClientRect();
  const cols = Math.max(1, Math.floor(rect.width / cell));
  const rows = Math.max(1, Math.floor(rect.height / cell));
  const canvasContainer = container.querySelector('.maplibregl-canvas-container');
  const covered: boolean[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const top = document.elementFromPoint(rect.left + (col + 0.5) * cell, rect.top + (row + 0.5) * cell);
      const free =
        top !== null &&
        (popup.contains(top) ||
          (canvasContainer?.contains(top) ?? false) ||
          // Markers sit directly in the map container, over the canvas.
          (container.contains(top) && top.closest('.maplibregl-marker') !== null));
      covered.push(!free);
    }
  }
  return { cols, rows, cell, covered };
}
