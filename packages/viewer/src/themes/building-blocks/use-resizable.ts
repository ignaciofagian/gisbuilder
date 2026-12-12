import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { clampPanelSize, type PanelSize } from './panel-placement';

interface ResizeStart {
  pointerId: number;
  pointerX: number;
  pointerY: number;
  size: PanelSize;
  max: PanelSize;
}

/** Keyboard step, in pixels, of the resize handle (arrow keys; ×4 with Shift). */
const KEYBOARD_STEP = 16;

/** Room left for the element from its top-left corner to the bottom-right of its offset parent. */
function roomOf(element: HTMLElement): PanelSize {
  const rect = element.getBoundingClientRect();
  const parent = element.offsetParent;
  const bounds =
    parent instanceof HTMLElement
      ? parent.getBoundingClientRect()
      : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  return { width: bounds.right - rect.left, height: bounds.bottom - rect.top };
}

function currentSize(element: HTMLElement): PanelSize {
  const rect = element.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

/**
 * Lets the user resize an absolutely positioned element from its bottom-right
 * corner, with the pointer or the arrow keys. The size never goes below `min`
 * nor beyond the element's offset parent. `size` is `null` until the user
 * resizes, so the caller keeps using its default size; `reset` goes back to it.
 */
export function useResizable(elementRef: RefObject<HTMLElement | null>, min: PanelSize, enabled = true) {
  const [size, setSize] = useState<PanelSize | null>(null);
  const start = useRef<ResizeStart | null>(null);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const element = elementRef.current;
      if (!enabled || !element || event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = {
        pointerId: event.pointerId,
        pointerX: event.clientX,
        pointerY: event.clientY,
        size: currentSize(element),
        max: roomOf(element),
      };
    },
    [elementRef, enabled],
  );

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const resize = start.current;
      if (!resize || resize.pointerId !== event.pointerId) return;
      const wanted = {
        width: resize.size.width + event.clientX - resize.pointerX,
        height: resize.size.height + event.clientY - resize.pointerY,
      };
      setSize(clampPanelSize(wanted, min, resize.max));
    },
    [min],
  );

  const onPointerEnd = useCallback((event: PointerEvent<HTMLElement>) => {
    if (start.current?.pointerId !== event.pointerId) return;
    start.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const element = elementRef.current;
      if (!enabled || !element) return;
      const step = event.shiftKey ? KEYBOARD_STEP * 4 : KEYBOARD_STEP;
      const deltas: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = deltas[event.key];
      if (!delta) return;
      event.preventDefault();
      const current = currentSize(element);
      const room = roomOf(element);
      setSize(
        clampPanelSize(
          { width: current.width + delta[0], height: current.height + delta[1] },
          min,
          // Shrinking is always allowed; growing stops at the edge of the area.
          { width: Math.max(room.width, current.width), height: Math.max(room.height, current.height) },
        ),
      );
    },
    [elementRef, enabled, min],
  );

  const reset = useCallback(() => setSize(null), []);

  return {
    size: enabled ? size : null,
    reset,
    /** Spread on the resize handle. */
    handleProps: enabled
      ? { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onKeyDown }
      : {},
  };
}
