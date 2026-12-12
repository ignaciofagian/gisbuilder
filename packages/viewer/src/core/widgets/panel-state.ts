/**
 * Pure helpers for the stack of open `panel` widgets. The stack is ordered by
 * z-order: the last id is the front-most (active) panel. Themes that show one
 * panel at a time open panels exclusively; floating themes keep several open.
 */

export interface PanelStackPatch {
  openPanelIds: string[];
  activePanelId: string | null;
}

export interface OpenPanelOptions {
  /** Close every other panel (themes that show a single panel). Defaults to `true`. */
  exclusive?: boolean;
}

function patch(openPanelIds: string[]): PanelStackPatch {
  return { openPanelIds, activePanelId: openPanelIds.at(-1) ?? null };
}

/** Opens (or brings to front) a panel. */
export function openPanelInStack(
  openIds: readonly string[],
  widgetId: string,
  { exclusive = true }: OpenPanelOptions = {},
): PanelStackPatch {
  if (exclusive) return patch([widgetId]);
  return patch([...openIds.filter((id) => id !== widgetId), widgetId]);
}

export function closePanelInStack(openIds: readonly string[], widgetId: string): PanelStackPatch {
  return patch(openIds.filter((id) => id !== widgetId));
}

/** Closes the panel when it is open, otherwise opens it. */
export function togglePanelInStack(
  openIds: readonly string[],
  widgetId: string,
  options?: OpenPanelOptions,
): PanelStackPatch {
  return openIds.includes(widgetId)
    ? closePanelInStack(openIds, widgetId)
    : openPanelInStack(openIds, widgetId, options);
}

/** `setActivePanel` semantics: `null` closes everything, an id opens that panel alone. */
export function setActivePanelInStack(widgetId: string | null): PanelStackPatch {
  return patch(widgetId === null ? [] : [widgetId]);
}

/** The parts of a widget instance that decide whether it opens on start. */
interface StartCandidate {
  id: string;
  enabled: boolean;
  placement: { type: string; order?: number; openOnStart?: boolean };
}

/**
 * Panel opened when the application starts: as in WAB, only the first
 * `panel` widget flagged `openOnStart` opens, first in launcher order
 * (`placement.order`, then config order), whatever the theme's panel mode.
 */
export function initialOpenPanelId(widgets: readonly StartCandidate[]): string | null {
  let first: StartCandidate | null = null;
  for (const widget of widgets) {
    const { placement } = widget;
    if (!widget.enabled || placement.type !== 'panel' || !placement.openOnStart) continue;
    if (first === null || (placement.order ?? 0) < (first.placement.order ?? 0)) first = widget;
  }
  return first?.id ?? null;
}
