import { z } from 'zod';
import { IdSchema } from './common.ts';

export const MapCornerSchema = z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right']);

export const WidgetPlacementSchema = z.discriminatedUnion('type', [
  /** Compact UI stacked in one of the map corners (zoom, home, scale bar...). */
  z.object({
    type: z.literal('map-control'),
    position: MapCornerSchema,
    order: z.number().default(0),
  }),
  /**
   * Icon button on the map, in one of the corners, that opens the widget in
   * its own floating panel, independent of the theme's panels. Buttons of the
   * same corner form a toolbar and only one of their panels is open at a time.
   * Counterpart of WAB's on-screen widgets (widget placeholders and widgets
   * placed on the map), as opposed to the header or launcher widgets.
   */
  z.object({
    type: z.literal('map-button'),
    position: MapCornerSchema,
    order: z.number().default(0),
    openOnStart: z.boolean().default(false),
  }),
  /**
   * Opened from a launcher into a panel (legend, layer list...). The layout
   * theme decides how launchers and panels look: docked side panel, card,
   * floating window or bottom sheet on narrow screens.
   */
  z.object({
    type: z.literal('panel'),
    order: z.number().default(0),
    openOnStart: z.boolean().default(false),
  }),
  /** Wide, short area (bottom drawer in most themes) for tabular widgets such as attribute tables. */
  z.object({
    type: z.literal('dock'),
    order: z.number().default(0),
    openOnStart: z.boolean().default(false),
  }),
  /** Rendered once at the application root and manages its own UI (splash dialogs...). */
  z.object({
    type: z.literal('overlay'),
  }),
]);

/**
 * A widget instance. `config` is validated by the widget's own schema at runtime,
 * which keeps widgets isolated: the app schema never needs to know about them.
 */
export const WidgetInstanceSchema = z.object({
  id: IdSchema,
  type: z.string().min(1),
  title: z.string().optional(),
  /** Lucide icon name (kebab-case) overriding the widget's default icon. */
  icon: z.string().optional(),
  enabled: z.boolean().default(true),
  placement: WidgetPlacementSchema,
  /**
   * Version of the format of `config`, set by the widget (see
   * `WidgetConfigVersioning`). Omitted means 1. Older configs are upgraded
   * when the app loads.
   */
  version: z.number().int().min(1).optional(),
  config: z.record(z.string(), z.unknown()).default({}),
});

export type MapCorner = z.infer<typeof MapCornerSchema>;
export type WidgetPlacement = z.infer<typeof WidgetPlacementSchema>;
export type WidgetPlacementType = WidgetPlacement['type'];
export type WidgetInstance = z.infer<typeof WidgetInstanceSchema>;
export type WidgetInstanceInput = z.input<typeof WidgetInstanceSchema>;
