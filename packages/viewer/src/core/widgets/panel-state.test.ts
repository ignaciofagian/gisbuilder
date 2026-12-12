import { describe, expect, it } from 'vitest';
import {
  closePanelInStack,
  initialOpenPanelId,
  openPanelInStack,
  setActivePanelInStack,
  togglePanelInStack,
} from './panel-state';

describe('panel stack', () => {
  it('opens exclusively by default', () => {
    expect(openPanelInStack(['a', 'b'], 'c')).toEqual({ openPanelIds: ['c'], activePanelId: 'c' });
  });

  it('stacks panels and brings an open one to the front when not exclusive', () => {
    const opened = openPanelInStack(['a'], 'b', { exclusive: false });
    expect(opened).toEqual({ openPanelIds: ['a', 'b'], activePanelId: 'b' });
    expect(openPanelInStack(opened.openPanelIds, 'a', { exclusive: false })).toEqual({
      openPanelIds: ['b', 'a'],
      activePanelId: 'a',
    });
  });

  it('closes a panel and activates the next one in z-order', () => {
    expect(closePanelInStack(['a', 'b'], 'b')).toEqual({ openPanelIds: ['a'], activePanelId: 'a' });
    expect(closePanelInStack(['a'], 'a')).toEqual({ openPanelIds: [], activePanelId: null });
  });

  it('toggles', () => {
    expect(togglePanelInStack(['a'], 'a')).toEqual({ openPanelIds: [], activePanelId: null });
    expect(togglePanelInStack(['a'], 'b')).toEqual({ openPanelIds: ['b'], activePanelId: 'b' });
    expect(togglePanelInStack(['a'], 'b', { exclusive: false })).toEqual({
      openPanelIds: ['a', 'b'],
      activePanelId: 'b',
    });
  });

  it('keeps the legacy setActivePanel semantics', () => {
    expect(setActivePanelInStack('x')).toEqual({ openPanelIds: ['x'], activePanelId: 'x' });
    expect(setActivePanelInStack(null)).toEqual({ openPanelIds: [], activePanelId: null });
  });
});

describe('initialOpenPanelId', () => {
  const panel = (id: string, order: number, openOnStart: boolean, enabled = true) => ({
    id,
    enabled,
    placement: { type: 'panel', order, openOnStart },
  });

  it('opens nothing when no panel widget is flagged', () => {
    expect(initialOpenPanelId([panel('a', 0, false)])).toBeNull();
    expect(initialOpenPanelId([])).toBeNull();
  });

  it('opens only the first flagged panel in launcher order', () => {
    expect(initialOpenPanelId([panel('a', 2, true), panel('b', 1, true), panel('c', 0, false)])).toBe('b');
    expect(initialOpenPanelId([panel('a', 0, true), panel('b', 0, true)])).toBe('a');
  });

  it('ignores disabled widgets and other placements', () => {
    expect(
      initialOpenPanelId([
        panel('off', 0, true, false),
        { id: 'dock', enabled: true, placement: { type: 'dock', order: 0, openOnStart: true } },
        panel('on', 5, true),
      ]),
    ).toBe('on');
  });
});
