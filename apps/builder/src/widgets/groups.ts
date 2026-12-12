import type { WidgetGroup } from '~/state/widget-ops';

export const GROUP_LABELS: Record<WidgetGroup, string> = {
  'map-control:top-left': 'Map · top left',
  'map-control:top-right': 'Map · top right',
  'map-control:bottom-left': 'Map · bottom left',
  'map-control:bottom-right': 'Map · bottom right',
  'map-button:top-left': 'Map buttons · top left',
  'map-button:top-right': 'Map buttons · top right',
  'map-button:bottom-left': 'Map buttons · bottom left',
  'map-button:bottom-right': 'Map buttons · bottom right',
  panel: 'Toolbar',
  dock: 'Bottom drawer',
  overlay: 'Start screen',
};

/** One line on what each place is for, shown under its heading. */
export const GROUP_HINTS: Partial<Record<WidgetGroup, string>> = {
  panel: 'Buttons in the app’s toolbar. Each one opens a panel.',
  dock: 'Tabs in a drawer at the bottom, for wide tools like tables.',
  overlay: 'Shown over the map when the app opens, like a splash screen.',
};
