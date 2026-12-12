import type { AppConfig } from '@ignaciofagian/gisbuilder-config';
import { useMemo, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { ViewerStore } from '@/core/store/viewer-store';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import type {
  DockController,
  LayoutSlots,
  LayoutTheme,
  PanelController,
  WidgetsByPlacement,
} from '@/themes/types';

function placementOrder(widget: ResolvedWidget): number {
  const { placement } = widget.instance;
  return placement.type === 'panel' || placement.type === 'dock' || placement.type === 'map-control'
    ? placement.order
    : 0;
}

/** Groups resolved widgets by placement, each group sorted by `order` (stable). */
export function groupWidgetsByPlacement(widgets: readonly ResolvedWidget[]): WidgetsByPlacement {
  const of = (type: 'panel' | 'dock' | 'overlay'): ResolvedWidget[] =>
    widgets
      .filter((widget) => widget.instance.placement.type === type)
      .sort((a, b) => placementOrder(a) - placementOrder(b));
  return { panel: of('panel'), dock: of('dock'), overlay: of('overlay') };
}

export interface UseLayoutSlotsOptions {
  config: AppConfig;
  store: ViewerStore;
  theme: LayoutTheme;
  widgets: readonly ResolvedWidget[];
  map: ReactNode;
  mapReady: boolean;
  appActions: ReactNode;
}

/** Builds the theme-agnostic slots model handed to the layout theme. */
export function useLayoutSlots({
  config,
  store,
  theme,
  widgets,
  map,
  mapReady,
  appActions,
}: UseLayoutSlotsOptions): LayoutSlots {
  const grouped = useMemo(() => groupWidgetsByPlacement(widgets), [widgets]);

  const openPanelIds = useStore(store, (state) => state.openPanelIds);
  const dockOpen = useStore(store, (state) => state.dockOpen);
  const activeDockId = useStore(store, (state) => state.activeDockId);

  const panels = useMemo<PanelController>(() => {
    const known = new Set(grouped.panel.map((widget) => widget.instance.id));
    const openIds = openPanelIds.filter((id) => known.has(id));
    const exclusive = theme.panelMode === 'single';
    const actions = store.getState();
    return {
      mode: theme.panelMode,
      openIds,
      activeId: openIds.at(-1) ?? null,
      isOpen: (widgetId) => openIds.includes(widgetId),
      open: (widgetId) => actions.openPanel(widgetId, { exclusive }),
      close: (widgetId) => actions.closePanel(widgetId),
      toggle: (widgetId) => actions.togglePanel(widgetId, { exclusive }),
      closeAll: () => actions.setActivePanel(null),
    };
  }, [grouped.panel, openPanelIds, store, theme.panelMode]);

  const dock = useMemo<DockController>(() => {
    const actions = store.getState();
    return {
      open: dockOpen,
      activeId: activeDockId,
      setOpen: (open) => actions.setDockOpen(open),
      activate: (widgetId) => {
        actions.setActiveDock(widgetId);
        actions.setDockOpen(true);
      },
    };
  }, [activeDockId, dockOpen, store]);

  const layout = useMemo(
    () => ({
      ...config.layout,
      theme: theme.id,
      panelSide: config.layout.panelSide ?? theme.defaultPanelSide ?? 'left',
    }),
    [config.layout, theme],
  );

  return useMemo<LayoutSlots>(
    () => ({ app: config.app, layout, map, mapReady, widgets: grouped, panels, dock, appActions }),
    [config.app, layout, map, mapReady, grouped, panels, dock, appActions],
  );
}
