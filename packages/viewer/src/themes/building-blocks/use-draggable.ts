import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

export interface DragOffset {
  x: number;
  y: number;
}

interface DragStart {
  pointerId: number;
  pointerX: number;
  pointerY: number;
  offset: DragOffset;
  rect: DOMRect;
  bounds: DOMRect;
}

/** Keyboard step, in pixels, of the move handle (arrow keys; ×4 with Shift). */
const KEYBOARD_STEP = 16;
/** Pointer travel, in pixels, beyond which a press on the handle counts as a drag rather than a click. */
const DRAG_THRESHOLD = 4;

function clampDelta(delta: number, min: number, max: number): number {
  return Math.min(Math.max(delta, Math.min(min, 0)), Math.max(max, 0));
}

/** Clamps a movement so the element stays inside its bounds. Exported for tests. */
export function clampMove(rect: DOMRect, bounds: DOMRect, dx: number, dy: number): DragOffset {
  return {
    x: clampDelta(dx, bounds.left - rect.left, bounds.right - rect.right),
    y: clampDelta(dy, bounds.top - rect.top, bounds.bottom - rect.bottom),
  };
}

function boundsOf(element: HTMLElement): DOMRect {
  const parent = element.offsetParent;
  return parent instanceof HTMLElement
    ? parent.getBoundingClientRect()
    : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
}

/**
 * Lets the user move an absolutely positioned element with a drag handle
 * (pointer events, so mouse, pen and touch) or with the arrow keys. The
 * element stays inside its offset parent. The offset is applied as a
 * `transform`, so it composes with the element's own CSS position.
 */
export function useDraggable(elementRef: RefObject<HTMLElement | null>, enabled = true) {
  const [offset, setOffset] = useState<DragOffset>({ x: 0, y: 0 });
  const start = useRef<DragStart | null>(null);
  const dragged = useRef(false);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const element = elementRef.current;
      if (!enabled || !element || event.button !== 0) return;
      // Let controls inside the handle (close, fold...) work normally; `data-drag-grip` marks the move button.
      const control =
        event.target instanceof Element ? event.target.closest('button, a, input, [role="button"]') : null;
      if (control && !control.hasAttribute('data-drag-grip')) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragged.current = false;
      start.current = {
        pointerId: event.pointerId,
        pointerX: event.clientX,
        pointerY: event.clientY,
        offset,
        rect: element.getBoundingClientRect(),
        bounds: boundsOf(element),
      };
    },
    [elementRef, enabled, offset],
  );

  const onPointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
    const drag = start.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const travel = Math.hypot(event.clientX - drag.pointerX, event.clientY - drag.pointerY);
    if (!dragged.current && travel < DRAG_THRESHOLD) return;
    dragged.current = true;
    const delta = clampMove(
      drag.rect,
      drag.bounds,
      event.clientX - drag.pointerX,
      event.clientY - drag.pointerY,
    );
    setOffset({ x: drag.offset.x + delta.x, y: drag.offset.y + delta.y });
  }, []);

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
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const move = moves[event.key];
      if (!move) return;
      event.preventDefault();
      const delta = clampMove(element.getBoundingClientRect(), boundsOf(element), move[0], move[1]);
      setOffset((current) => ({ x: current.x + delta.x, y: current.y + delta.y }));
    },
    [elementRef, enabled],
  );

  const reset = useCallback(() => setOffset({ x: 0, y: 0 }), []);
  /** True when the last press on the handle moved the element (use it to ignore the click that ends a drag). */
  const wasDragged = useCallback(() => dragged.current, []);

  return {
    offset: enabled ? offset : { x: 0, y: 0 },
    reset,
    wasDragged,
    /** Spread on the drag handle (e.g. the panel header). */
    handleProps: enabled
      ? { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd }
      : {},
    /** Spread on a focusable "move" button for keyboard users. */
    keyboardProps: { onKeyDown },
  };
}
