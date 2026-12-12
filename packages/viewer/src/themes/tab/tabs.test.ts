import { describe, expect, it } from 'vitest';
import { MAX_TABS, splitTabs } from './tabs';

describe('splitTabs', () => {
  const items = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

  it('shows every tab up to the maximum', () => {
    expect(splitTabs([])).toEqual({ visible: [], overflow: [] });
    expect(splitTabs(items(MAX_TABS))).toEqual({ visible: items(5), overflow: [] });
  });

  it('shows four tabs plus "more" beyond five', () => {
    expect(splitTabs(items(6))).toEqual({ visible: [0, 1, 2, 3], overflow: [4, 5] });
    expect(splitTabs(items(9)).overflow).toEqual([4, 5, 6, 7, 8]);
  });

  it('accepts another maximum', () => {
    expect(splitTabs(items(4), 3)).toEqual({ visible: [0, 1], overflow: [2, 3] });
  });
});
