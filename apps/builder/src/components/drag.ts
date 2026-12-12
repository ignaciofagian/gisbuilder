import type { DragEvent } from 'react';

/**
 * Small helpers for native HTML drag and drop (no library): the builder's
 * lists only need "drop before / after / inside this row".
 */
export type DropZone = 'before' | 'after' | 'inside';

/** Where the pointer is over a row: top half before, bottom half after; the middle is "inside" for containers. */
export function dropZoneOf(event: DragEvent<HTMLElement>, container = false): DropZone {
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = (event.clientY - rect.top) / rect.height;
  if (container) return ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
  return ratio < 0.5 ? 'before' : 'after';
}

/** Starts a drag carrying an id under a builder-specific type, so other drops ignore it. */
export function startDrag(event: DragEvent<HTMLElement>, type: string, id: string): void {
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(type, id);
  event.dataTransfer.setData('text/plain', id);
}

export const isDragOf = (event: DragEvent<HTMLElement>, type: string): boolean =>
  event.dataTransfer.types.includes(type);

/** The thin line that shows where a dragged row will land. */
export const dropLineClass = (zone: DropZone | null): string =>
  zone === 'before'
    ? 'before:absolute before:inset-x-1 before:-top-px before:h-0.5 before:rounded-full before:bg-primary'
    : zone === 'after'
      ? 'after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary'
      : zone === 'inside'
        ? 'ring-2 ring-primary ring-inset bg-primary/5'
        : '';
