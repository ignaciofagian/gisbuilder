import { z } from 'zod';

export const AttributeTableWidgetConfigSchema = z.object({
  /** Restrict the table to these layer ids. Every listed vector layer when omitted. */
  layerIds: z.array(z.string()).optional(),
  /** Also offer layers added at runtime (e.g. with the add-data widget). */
  includeRuntimeLayers: z.boolean().default(true),
  /** Maximum number of features loaded per layer. */
  maxFeatures: z.number().int().positive().default(10_000),
  /** Initial state of the "only features in the current map extent" filter. */
  filterByExtent: z.boolean().default(false),
  /** Zoom used when the clicked feature is a single point. */
  pointZoom: z.number().min(0).max(24).default(16),
});

export type AttributeTableWidgetConfig = z.infer<typeof AttributeTableWidgetConfigSchema>;
