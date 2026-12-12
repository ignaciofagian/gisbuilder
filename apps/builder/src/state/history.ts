/**
 * Undo/redo over immutable snapshots. Documents are never mutated, so a
 * snapshot is just a reference and unchanged branches are shared.
 */
export interface History<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
  /** Key of the last commit, used to merge rapid edits of the same field into one step. */
  readonly lastKey?: string;
  readonly lastAt?: number;
}

export const HISTORY_LIMIT = 200;
/** Edits with the same key closer than this are merged (typing a title is one undo step). */
export const COALESCE_MS = 1000;

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}

export function commit<T>(history: History<T>, next: T, key?: string, now: number = Date.now()): History<T> {
  if (Object.is(next, history.present)) return history;
  const coalesce =
    key !== undefined &&
    key === history.lastKey &&
    history.lastAt !== undefined &&
    now - history.lastAt < COALESCE_MS;
  const past = coalesce ? history.past : [...history.past, history.present].slice(-HISTORY_LIMIT);
  return { past, present: next, future: [], lastKey: key, lastAt: now };
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...rest] = history.future;
  if (next === undefined) return history;
  return { past: [...history.past, history.present], present: next, future: rest };
}
