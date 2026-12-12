import { z } from 'zod';
import { LayerGroupSchema, LayerSchema } from './layers.ts';
import { MapConfigSchema } from './map.ts';
import { ThemeSchema } from './theme.ts';
import { WidgetInstanceSchema } from './widgets.ts';
import { AuthSchema } from './auth.ts';
import { DashboardGridSchema, dashboardNodes } from './dashboard.ts';
import { I18nSchema } from './i18n.ts';

export const CURRENT_SCHEMA_VERSION = 1;

export const AppInfoSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  /** URL (or data URI) of the logo shown in the header. */
  logo: z.string().optional(),
  /**
   * Default BCP 47 locale of the app (UI language and number/date formatting).
   * Kept for backwards compatibility: `i18n.defaultLocale` takes precedence
   * when both are set. When neither is set, the browser language is used.
   */
  locale: z.string().optional(),
});

/**
 * Layout themes the viewer can render. Each one reproduces the distribution of
 * UI elements of an ArcGIS Web AppBuilder theme (with its own look):
 *
 * - `foldable`: WAB Foldable Theme (the WAB default). Header with the widget
 *   icons on the right, foldable panel docked at the side of the map.
 * - `launchpad`: WAB Launchpad Theme. No header, floating title box, anchor
 *   bar at the bottom-left, several floating panels at once.
 * - `jewelry-box`: WAB Jewelry Box Theme. Header, compact icon box at the
 *   top-right of the map, panels open as a card below it.
 * - `tab`: WAB Tab Theme. Header, vertical tab strip at the side and a
 *   full-height panel.
 * - `dart`: WAB Dart Theme. Dock bar centered at the bottom of the map with
 *   the title and widget icons, panels float above it.
 *
 * Widgets never depend on the theme: a theme only decides where and how each
 * placement (`panel`, `dock`...) is presented.
 */
export const LAYOUT_THEME_IDS = ['foldable', 'launchpad', 'jewelry-box', 'tab', 'dart', 'dashboard'] as const;
export const DEFAULT_LAYOUT_THEME_ID = 'foldable' satisfies (typeof LAYOUT_THEME_IDS)[number];

export const LayoutThemeIdSchema = z.enum(LAYOUT_THEME_IDS);

export const PanelSideSchema = z.enum(['left', 'right']);

/** How the buttons on the map (`map-button` widgets) of a corner line up. */
export const MapButtonDirectionSchema = z.enum(['horizontal', 'vertical']);

/** Theme-agnostic layout options. Each theme applies the ones that make sense for it. */
export const LayoutSchema = z.object({
  /** Layout theme (distribution of the UI chrome). Overridable at runtime with `?layoutTheme=<id>`. */
  theme: LayoutThemeIdSchema.default(DEFAULT_LAYOUT_THEME_ID),
  /** Show the top header in themes that have one (foldable, jewelry-box, tab). */
  header: z.boolean().default(true),
  /**
   * Side of the map where docked panels open (foldable, tab). When omitted,
   * each theme uses its natural side: right for foldable, left for tab.
   */
  panelSide: PanelSideSchema.optional(),
  /** Panel width in pixels (docked, card and floating panels). */
  panelWidth: z.number().int().min(240).max(720).default(360),
  /** Initial height in pixels of the bottom dock drawer (tabular widgets). Users can resize it. */
  dockHeight: z.number().int().min(120).max(800).default(280),
  /**
   * Buttons on the map: `horizontal` puts them in a row beside the zoom
   * buttons, as Web AppBuilder places its on-screen widgets; `vertical` stacks
   * them in a column under the zoom buttons.
   */
  mapButtons: MapButtonDirectionSchema.default('horizontal'),
  /**
   * Grid of the `dashboard` theme: cards with `panel` widgets around the
   * map. When omitted, the panel widgets fill a column beside the map.
   */
  dashboard: DashboardGridSchema.optional(),
});

export const MetadataSchema = z
  .object({
    generator: z.string(),
    generatedAt: z.string(),
    source: z.string(),
  })
  .partial();

export const AppConfigSchema = z
  .object({
    $schema: z.string().optional(),
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    app: AppInfoSchema,
    theme: ThemeSchema.default({ mode: 'light', colors: {} }),
    layout: LayoutSchema.prefault({}),
    map: MapConfigSchema,
    layerGroups: z.array(LayerGroupSchema).default([]),
    /** Operational layers, ordered bottom to top. */
    layers: z.array(LayerSchema).default([]),
    widgets: z.array(WidgetInstanceSchema).default([]),
    /** Access to secured services (sign-in, API keys, proxy). */
    auth: AuthSchema.optional(),
    /** UI language: default and supported locales, and text overrides. */
    i18n: I18nSchema.optional(),
    metadata: MetadataSchema.optional(),
  })
  .superRefine((config, ctx) => {
    reportDuplicates(
      config.layers.map((layer) => layer.id),
      ['layers'],
      ctx,
    );
    reportDuplicates(
      config.widgets.map((widget) => widget.id),
      ['widgets'],
      ctx,
    );
    reportDuplicates(
      config.layerGroups.map((group) => group.id),
      ['layerGroups'],
      ctx,
    );

    const groupIds = new Set(config.layerGroups.map((group) => group.id));
    config.layers.forEach((layer, index) => {
      if (layer.groupId !== undefined && !groupIds.has(layer.groupId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['layers', index, 'groupId'],
          message: `Unknown layer group "${layer.groupId}"`,
        });
      }
    });
    const widgetIds = new Set(config.widgets.map((widget) => widget.id));
    const placedWidgetIds = new Set<string>();
    for (const node of config.layout.dashboard ? dashboardNodes(config.layout.dashboard) : []) {
      for (const widgetId of node.type === 'widgets' ? node.widgetIds : []) {
        if (!widgetIds.has(widgetId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['layout', 'dashboard'],
            message: `Unknown widget "${widgetId}" in the dashboard grid`,
          });
        }
        // A widget is mounted once: in two places it would run twice and fight over its panel.
        if (placedWidgetIds.has(widgetId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['layout', 'dashboard'],
            message: `Widget "${widgetId}" is placed more than once in the dashboard grid`,
          });
        }
        placedWidgetIds.add(widgetId);
      }
    }
    config.layerGroups.forEach((group, index) => {
      if (group.parentId !== undefined && !groupIds.has(group.parentId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['layerGroups', index, 'parentId'],
          message: `Unknown parent group "${group.parentId}"`,
        });
      }
    });
  });

function reportDuplicates(ids: string[], path: (string | number)[], ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  ids.forEach((id, index) => {
    if (seen.has(id)) {
      ctx.addIssue({ code: 'custom', path: [...path, index, 'id'], message: `Duplicated id "${id}"` });
    }
    seen.add(id);
  });
}

/** Fully resolved configuration (defaults applied), as consumed by the viewer. */
export type AppConfig = z.infer<typeof AppConfigSchema>;
/** Configuration as written on disk (defaults may be omitted). */
export type AppConfigInput = z.input<typeof AppConfigSchema>;
export type AppInfo = z.infer<typeof AppInfoSchema>;
export type Layout = z.infer<typeof LayoutSchema>;
export type LayoutThemeId = z.infer<typeof LayoutThemeIdSchema>;
export type PanelSide = z.infer<typeof PanelSideSchema>;
export type MapButtonDirection = z.infer<typeof MapButtonDirectionSchema>;
