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
  config: z.record(z.string(), z.unknown()).default({}),
});

export type MapCorner = z.infer<typeof MapCornerSchema>;
export type WidgetPlacement = z.infer<typeof WidgetPlacementSchema>;
export type WidgetPlacementType = WidgetPlacement['type'];
export type WidgetInstance = z.infer<typeof WidgetInstanceSchema>;
export type WidgetInstanceInput = z.input<typeof WidgetInstanceSchema>;
