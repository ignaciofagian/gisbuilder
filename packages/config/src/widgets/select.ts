import { z } from 'zod';
import { CssColorSchema, ZoomSchema } from '../schema/common.ts';

export const SelectToolSchema = z.enum(['rectangle', 'polygon', 'lasso', 'point']);

export const SelectWidgetConfigSchema = z.object({
  /** Drawing tools offered, in display order. The first one is active by default. */
  tools: z.array(SelectToolSchema).min(1).default(['rectangle', 'polygon', 'lasso', 'point']),
  /** Selectable layers (`geojson` and `arcgis-feature`). Every listed vector layer when omitted. */
  layerIds: z.array(z.string()).optional(),
  /** Layers initially checked as selectable. All offered layers when omitted. */
  defaultLayerIds: z.array(z.string()).optional(),
  /** Also offer layers added at runtime (e.g. with the add-data widget). */
  includeRuntimeLayers: z.boolean().default(true),
  /** Only select in layers that are currently visible. */
  visibleLayersOnly: z.boolean().default(true),
  /** Color of the selection highlight. The theme's primary color when omitted. */
  highlightColor: CssColorSchema.optional(),
  /** Pixel tolerance of the point tool. */
  pointTolerance: z.number().int().min(0).max(50).default(5),
  /** Zoom used when zooming to a single selected point. */
  pointZoom: ZoomSchema.default(16),
  /** Clear the selection when the widget is closed. */
  clearOnClose: z.boolean().default(false),
});

export type SelectTool = z.infer<typeof SelectToolSchema>;
export type SelectWidgetConfig = z.infer<typeof SelectWidgetConfigSchema>;
