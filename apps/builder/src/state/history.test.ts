import { describe, expect, it } from 'vitest';
import { COALESCE_MS, commit, createHistory, redo, undo } from './history';

describe('history', () => {
  it('undoes and redoes', () => {
    let history = createHistory('a');
    history = commit(history, 'b', undefined, 0);
    history = commit(history, 'c', undefined, 10);
    history = undo(history);
    expect(history.present).toBe('b');
    history = redo(history);
    expect(history.present).toBe('c');
  });

  it('merges quick edits with the same key into one step', () => {
    let history = createHistory('');
    history = commit(history, 'H', 'title', 0);
    history = commit(history, 'Hi', 'title', 100);
    expect(history.past).toEqual(['']);
    history = commit(history, 'Hi!', 'title', 100 + COALESCE_MS + 1);
    expect(history.past).toEqual(['', 'Hi']);
  });

  it('drops the redo stack on a new edit and ignores no-op commits', () => {
    let history = commit(createHistory(1), 2, undefined, 0);
    history = undo(history);
    history = commit(history, 3, undefined, 1);
    expect(history.future).toEqual([]);
    expect(commit(history, 3)).toBe(history);
  });
});
