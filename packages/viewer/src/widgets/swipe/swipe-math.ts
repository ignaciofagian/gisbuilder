import type { SwipeOrientation } from '@ignaciofagian/gisbuilder-config';

export type RevealSide = 'start' | 'end';

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function percent(value: number): string {
  return `${Number((clamp(value) * 100).toFixed(3))}%`;
}

/**
 * CSS `clip-path` that keeps the swiped layers visible on one side of the
 * divider. `position` is the divider's fraction of the map width (vertical
 * divider) or height (horizontal divider); `start` is left or top.
 */
export function swipeClipPath(orientation: SwipeOrientation, position: number, side: RevealSide): string {
  const before = percent(position);
  const after = percent(1 - position);
  if (orientation === 'vertical') {
    return side === 'start' ? `inset(0 ${after} 0 0)` : `inset(0 0 0 ${before})`;
  }
  return side === 'start' ? `inset(0 0 ${after} 0)` : `inset(${before} 0 0 0)`;
}

/** Divider position as a fraction, from a pointer position inside the map's bounding box. */
export function positionFromPointer(
  orientation: SwipeOrientation,
  pointer: { x: number; y: number },
  box: { left: number; top: number; width: number; height: number },
): number {
  if (orientation === 'vertical') return box.width > 0 ? clamp((pointer.x - box.left) / box.width) : 0.5;
  return box.height > 0 ? clamp((pointer.y - box.top) / box.height) : 0.5;
}

const SMALL_STEP = 0.01;
const LARGE_STEP = 0.1;

/**
 * Divider position after a key press (slider-like keyboard support), or
 * `null` for keys the divider does not handle. Arrow keys move by 1%
 * (10% with Shift), Page Up/Down by 10%, Home/End jump to the edges.
 */
export function positionFromKey(position: number, key: string, shiftKey = false): number | null {
  const step = shiftKey ? LARGE_STEP : SMALL_STEP;
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return clamp(position - step);
    case 'ArrowRight':
    case 'ArrowDown':
      return clamp(position + step);
    case 'PageUp':
      return clamp(position - LARGE_STEP);
    case 'PageDown':
      return clamp(position + LARGE_STEP);
    case 'Home':
      return 0;
    case 'End':
      return 1;
    default:
      return null;
  }
}
