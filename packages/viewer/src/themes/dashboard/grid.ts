import type { DashboardNode } from '@ignaciofagian/gisbuilder-config';

/** Share of the default widget column, in percent. */
const DEFAULT_COLUMN_SIZE = 30;

/**
 * Grid used when the config has none: every panel widget in a card of its
 * own, stacked in a column at the left of the map.
 */
export function defaultDashboardGrid(panelWidgetIds: readonly string[]): DashboardNode {
  if (panelWidgetIds.length === 0) return { type: 'map' };
  return {
    type: 'row',
    children: [
      {
        type: 'column',
        size: DEFAULT_COLUMN_SIZE,
        children: panelWidgetIds.map((id) => ({ type: 'widgets', widgetIds: [id] })),
      },
      { type: 'map', size: 100 - DEFAULT_COLUMN_SIZE },
    ],
  };
}

/**
 * Keeps only the widgets that can be shown (enabled `panel` widgets), each
 * at its first place only, drops the cards left empty and collapses rows and
 * columns with a single child (the child takes the parent's size). Returns
 * `null` when nothing is left. `available` loses the widgets placed.
 */
function prune(node: DashboardNode, available: Set<string>): DashboardNode | null {
  if (node.type === 'map') return node;
  if (node.type === 'widgets') {
    const widgetIds = node.widgetIds.filter((id) => available.delete(id));
    return widgetIds.length > 0 ? { ...node, widgetIds } : null;
  }
  const children = node.children.flatMap((child) => prune(child, available) ?? []);
  if (children.length === 0) return null;
  if (children.length === 1) {
    const [only] = children as [DashboardNode];
    return node.size === undefined ? only : { ...only, size: node.size };
  }
  return { ...node, children };
}

/** The grid to render: the configured one, cleaned up, or the default one. */
export function resolveDashboardGrid(
  grid: DashboardNode | undefined,
  panelWidgetIds: readonly string[],
): DashboardNode {
  const resolved = grid ? prune(grid, new Set(panelWidgetIds)) : null;
  return resolved ?? defaultDashboardGrid(panelWidgetIds);
}

/** Widgets placed in a grid, in reading order. */
export function dashboardWidgetIds(node: DashboardNode): string[] {
  if (node.type === 'map') return [];
  if (node.type === 'widgets') return [...node.widgetIds];
  return node.children.flatMap(dashboardWidgetIds);
}
