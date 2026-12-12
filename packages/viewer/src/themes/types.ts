import type { AppInfo, Layout, LayoutThemeId, PanelSide } from '@ignaciofagian/gisbuilder-config';
import type { ComponentType, ReactNode } from 'react';
import type { ResolvedWidget } from '@/core/widgets/resolve';

/**
 * How a theme presents `panel` widgets: one at a time (docked panel, card...)
 * or several at once (floating windows).
 */
export type PanelMode = 'single' | 'multiple';

/** Open/close state of the `panel` widgets, already adapted to the theme's panel mode. */
export interface PanelController {
  readonly mode: PanelMode;
  /** Open panel ids in z-order; the last one is the front-most. */
  readonly openIds: readonly string[];
  /** Front-most open panel, if any. */
  readonly activeId: string | null;
  isOpen: (widgetId: string) => boolean;
  open: (widgetId: string) => void;
  close: (widgetId: string) => void;
  toggle: (widgetId: string) => void;
  closeAll: () => void;
}

/** State of the bottom dock drawer that hosts `dock` widgets. */
export interface DockController {
  readonly open: boolean;
  /** Selected dock widget (tab). */
  readonly activeId: string | null;
  setOpen: (open: boolean) => void;
  /** Selects a dock widget and expands the drawer. */
  activate: (widgetId: string) => void;
}

/** Layout options with the theme-dependent defaults resolved. */
export interface ResolvedLayout extends Omit<Layout, 'panelSide'> {
  readonly panelSide: PanelSide;
}

/** Resolved widgets grouped by placement, sorted by their configured `order`. */
export interface WidgetsByPlacement {
  readonly panel: readonly ResolvedWidget[];
  readonly dock: readonly ResolvedWidget[];
  /**
   * Rendered by the shell at the application root, whatever the theme. Exposed
   * for information only: themes must not render them.
   */
  readonly overlay: readonly ResolvedWidget[];
}

/**
 * Theme-agnostic model of the page. A theme receives it and returns the
 * whole page layout; it never needs to know which widgets are configured.
 */
export interface LayoutSlots {
  readonly app: AppInfo;
  /**
   * Layout options from the config, with the theme resolved (query parameter
   * override applied) and `panelSide` defaulting to the theme's natural side.
   */
  readonly layout: ResolvedLayout;
  /**
   * The map (canvas plus `map-control` corner widgets). Render it exactly once,
   * at a stable position in the tree, inside an element with a size: moving it
   * between parents would recreate the map.
   */
  readonly map: ReactNode;
  /** True once the map engine is ready. Widget bodies wait for it. */
  readonly mapReady: boolean;
  readonly widgets: WidgetsByPlacement;
  readonly panels: PanelController;
  readonly dock: DockController;
  /**
   * App-wide buttons (the color mode menu), styled for header-colored chrome.
   * Themes render them next to the app title; `null` when there are none.
   */
  readonly appActions: ReactNode;
}

export interface LayoutThemeProps {
  slots: LayoutSlots;
}

export interface LayoutTheme {
  readonly id: LayoutThemeId;
  readonly title: string;
  readonly description?: string;
  /** Web AppBuilder theme whose UI distribution this layout reproduces. */
  readonly wabTheme?: string;
  readonly panelMode: PanelMode;
  /** Side used for docked panels when the config does not set `layout.panelSide`. */
  readonly defaultPanelSide?: PanelSide;
  readonly component: ComponentType<LayoutThemeProps>;
}

/** Identity helper, mirrors `defineWidget`. */
export function defineLayoutTheme(theme: LayoutTheme): LayoutTheme {
  return theme;
}
