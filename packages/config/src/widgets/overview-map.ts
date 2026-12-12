import { z } from 'zod';
import { CssColorSchema } from '../schema/common.ts';

export const OverviewMapWidgetConfigSchema = z.object({
  /** Basemap shown in the inset. Follows the active basemap when omitted. */
  basemapId: z.string().optional(),
  /** How many zoom levels the inset is zoomed out compared to the main map. */
  zoomOffset: z.number().min(0).max(10).default(4),
  /** Inset size in CSS pixels. */
  width: z.number().int().min(80).max(480).default(200),
  height: z.number().int().min(60).max(480).default(140),
  /** Show the inset expanded when the app starts (on wide screens: on phones it starts collapsed). */
  expandedOnStart: z.boolean().default(true),
  /** Color of the extent box. The theme's primary color when omitted. */
  boxColor: CssColorSchema.optional(),
});

export type OverviewMapWidgetConfig = z.infer<typeof OverviewMapWidgetConfigSchema>;
