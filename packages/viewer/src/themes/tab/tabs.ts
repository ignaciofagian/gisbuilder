/** Most tabs the WAB Tab theme sidebar shows; beyond it the last one becomes "more". */
export const MAX_TABS = 5;

export interface SplitTabs<T> {
  /** Tabs shown in the sidebar. */
  visible: T[];
  /** Tabs listed under the "more" tab (empty when everything fits). */
  overflow: T[];
}

/**
 * WAB Tab theme overflow rule: up to `max` tabs are all shown; with more,
 * the first `max - 1` are shown and the rest go under a "more" tab.
 */
export function splitTabs<T>(items: readonly T[], max = MAX_TABS): SplitTabs<T> {
  if (items.length <= max) return { visible: [...items], overflow: [] };
  const shown = Math.max(0, max - 1);
  return { visible: items.slice(0, shown), overflow: items.slice(shown) };
}
