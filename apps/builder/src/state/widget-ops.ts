import type {
  AppConfigInput,
  DashboardNode,
  MapCorner,
  WidgetInstanceInput,
  WidgetPlacement,
} from '@ignaciofagian/gisbuilder-config';
import { supportsPlacement } from '@/core/widgets/resolve';
import type { WidgetDefinition } from '@/core/widgets/types';

/**
 * Pure, immutable operations on the document's widgets. Widgets are shown in
 * groups that mirror where they appear in the app: each map corner, the
 * buttons on the map that open their own panel, the panel launchers, the
 * bottom drawer and the overlays.
 */
export type WidgetGroup =
  `map-control:${MapCorner}` | `map-button:${MapCorner}` | 'panel' | 'dock' | 'overlay';

export const MAP_CORNERS: readonly MapCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

type PlacementInput = WidgetInstanceInput['placement'];

export function groupOf(placement: PlacementInput): WidgetGroup {
  return placement.type === 'map-control' || placement.type === 'map-button'
    ? `${placement.type}:${placement.position}`
    : placement.type;
}

function orderOf(placement: PlacementInput): number {
  return 'order' in placement ? (placement.order ?? 0) : 0;
}

/** Widgets of a group in display order (`order`, then position in the file). */
export function widgetsInGroup(document: AppConfigInput, group: WidgetGroup): WidgetInstanceInput[] {
  return (document.widgets ?? [])
    .map((widget, index) => ({ widget, index }))
    .filter(({ widget }) => groupOf(widget.placement) === group)
    .sort((a, b) => orderOf(a.widget.placement) - orderOf(b.widget.placement) || a.index - b.index)
    .map(({ widget }) => widget);
}

/** The placement a new widget gets in a group, after the widgets already there. */
export function placementFor(document: AppConfigInput, group: WidgetGroup): WidgetPlacement {
  const order = widgetsInGroup(document, group).length;
  if (group === 'overlay') return { type: 'overlay' };
  if (group === 'panel' || group === 'dock') return { type: group, order, openOnStart: false };
  if (group.startsWith('map-button:'))
    return {
      type: 'map-button',
      position: group.slice('map-button:'.length) as MapCorner,
      order,
      openOnStart: false,
    };
  return { type: 'map-control', position: group.slice('map-control:'.length) as MapCorner, order };
}

export function canPlaceIn(definition: Pick<WidgetDefinition, 'placements'>, group: WidgetGroup): boolean {
  return supportsPlacement(definition, placementTypeOf(group));
}

function placementTypeOf(group: WidgetGroup): WidgetPlacement['type'] {
  if (group.startsWith('map-control')) return 'map-control';
  if (group.startsWith('map-button')) return 'map-button';
  return group as 'panel' | 'dock' | 'overlay';
}

/** The group a widget lands in when added without choosing one. */
export function defaultGroup(
  definition: Pick<WidgetDefinition, 'placements' | 'defaultPlacement'>,
): WidgetGroup {
  if (definition.defaultPlacement) return groupOf(definition.defaultPlacement);
  const first = definition.placements[0] ?? 'panel';
  if (first === 'map-control' || first === 'map-button') return `${first}:top-right`;
  return first;
}

export function uniqueWidgetId(document: AppConfigInput, base: string): string {
  const taken = new Set((document.widgets ?? []).map((widget) => widget.id));
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base}-${index}`)) index++;
  return `${base}-${index}`;
}

export function addWidget(
  document: AppConfigInput,
  definition: Pick<
    WidgetDefinition,
    'type' | 'placements' | 'defaultPlacement' | 'defaultConfig' | 'versioning'
  >,
  group: WidgetGroup = defaultGroup(definition),
): { document: AppConfigInput; id: string } {
  const id = uniqueWidgetId(document, definition.type);
  const widget: WidgetInstanceInput = {
    id,
    type: definition.type,
    placement: placementFor(document, group),
    // Configs start at the widget's current format; version 1 is the default and is not written.
    ...(definition.versioning && definition.versioning.version > 1
      ? { version: definition.versioning.version }
      : {}),
    config: structuredClone((definition.defaultConfig as Record<string, unknown> | undefined) ?? {}),
  };
  return { document: { ...document, widgets: [...(document.widgets ?? []), widget] }, id };
}

export function updateWidget(
  document: AppConfigInput,
  id: string,
  change: (widget: WidgetInstanceInput) => WidgetInstanceInput,
): AppConfigInput {
  return {
    ...document,
    widgets: (document.widgets ?? []).map((widget) => (widget.id === id ? change(widget) : widget)),
  };
}

export function removeWidget(document: AppConfigInput, id: string): AppConfigInput {
  const widgets = (document.widgets ?? []).filter((widget) => widget.id !== id);
  const grid = document.layout?.dashboard;
  if (!grid) return { ...document, widgets };
  // The dashboard grid must not name a widget that is gone: drop it, and the cells left empty.
  const dashboard = withoutDashboardWidget(grid as DashboardNode, id);
  return { ...document, widgets, layout: { ...document.layout, dashboard: dashboard ?? { type: 'map' } } };
}

function withoutDashboardWidget(node: DashboardNode, id: string): DashboardNode | undefined {
  if (node.type === 'map') return node;
  if (node.type === 'widgets') {
    const widgetIds = node.widgetIds.filter((widgetId) => widgetId !== id);
    return widgetIds.length > 0 ? { ...node, widgetIds } : undefined;
  }
  const children = node.children.flatMap((child) => withoutDashboardWidget(child, id) ?? []);
  return children.length > 0 ? { ...node, children } : undefined;
}

/** Rewrites `order` of a group's widgets following `ids`. */
function renumber(document: AppConfigInput, ids: readonly string[]): AppConfigInput {
  const orders = new Map(ids.map((id, index) => [id, index]));
  return {
    ...document,
    widgets: (document.widgets ?? []).map((widget) => {
      const order = orders.get(widget.id);
      if (order === undefined || widget.placement.type === 'overlay') return widget;
      return { ...widget, placement: { ...widget.placement, order } };
    }),
  };
}

/** Moves a widget up (`-1`) or down (`+1`) within its group. */
export function moveWidget(document: AppConfigInput, id: string, delta: -1 | 1): AppConfigInput {
  const widget = document.widgets?.find((candidate) => candidate.id === id);
  if (!widget) return document;
  const ids = widgetsInGroup(document, groupOf(widget.placement)).map((candidate) => candidate.id);
  const from = ids.indexOf(id);
  const to = from + delta;
  if (to < 0 || to >= ids.length) return document;
  [ids[from], ids[to]] = [ids[to]!, ids[from]!];
  return renumber(document, ids);
}

/** Moves a widget to another group (e.g. another map corner), at the end. */
export function moveWidgetToGroup(document: AppConfigInput, id: string, group: WidgetGroup): AppConfigInput {
  const widget = document.widgets?.find((candidate) => candidate.id === id);
  if (!widget || groupOf(widget.placement) === group) return document;
  const placement = placementFor(document, group);
  const keepOpen = 'openOnStart' in widget.placement && 'openOnStart' in placement;
  return updateWidget(document, id, (current) => ({
    ...current,
    placement: keepOpen
      ? { ...placement, openOnStart: (current.placement as { openOnStart?: boolean }).openOnStart }
      : placement,
  }));
}

/**
 * Drops a widget in a group before another widget (or last), the drag-and-drop
 * move. Keeps "open on start" when both places support it.
 */
export function placeWidget(
  document: AppConfigInput,
  id: string,
  group: WidgetGroup,
  beforeId: string | null,
): AppConfigInput {
  if (id === beforeId) return document;
  const moved = moveWidgetToGroup(document, id, group);
  const ids = widgetsInGroup(moved, group)
    .map((widget) => widget.id)
    .filter((candidate) => candidate !== id);
  const index = beforeId === null ? -1 : ids.indexOf(beforeId);
  ids.splice(index < 0 ? ids.length : index, 0, id);
  return renumber(moved, ids);
}
