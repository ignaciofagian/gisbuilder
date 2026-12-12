import { z } from 'zod';
import { CssColorSchema, IdSchema, ZoomSchema } from '../schema/common.ts';

/** One layer summarized by the widget. */
export const InfoSummaryLayerSchema = z.object({
  /** Summarized layer: an `arcgis-feature` or `geojson` layer, or an `arcgis-map-image` layer plus `sublayer`. */
  layerId: IdSchema,
  /** Sub-layer id of an `arcgis-map-image` layer (queried at `<service>/<sublayer>`). */
  sublayer: z.number().int().min(0).optional(),
  /** Label of the layer in the summary. The layer title when omitted. */
  title: z.string().min(1).optional(),
  /**
   * Title of each listed feature, a template with `{FIELD}` placeholders.
   * The layer's popup title when omitted, then the first non-empty attribute.
   */
  featureTitle: z.string().min(1).optional(),
  /** Fields shown under each feature title. None when omitted. Not used in SQL: any field name is valid. */
  fields: z.array(z.string().min(1)).default([]),
});

/**
 * Lists the features of a few layers, with their counts: the features in the
 * current map extent (updated as the map moves) or every feature of each
 * layer. Hidden layers are listed dimmed and are not queried.
 */
export const InfoSummaryWidgetConfigSchema = z.object({
  layers: z.array(InfoSummaryLayerSchema).min(1),
  /** Which features are counted and listed: those in the current map extent, or all of them. */
  scope: z.enum(['extent', 'all']).default('extent'),
  /** Show the number of features next to each layer. */
  showCount: z.boolean().default(true),
  /** Start with every layer expanded, listing its features. */
  expanded: z.boolean().default(false),
  /** Features listed per layer; a "more" note tells when there are more. */
  maxFeatures: z.number().int().positive().max(1000).default(50),
  /** Re-query the layers every this many seconds. No periodic refresh when omitted. */
  refreshInterval: z.number().min(5).optional(),
  /** Color of the highlighted feature. The theme's primary color when omitted. */
  highlightColor: CssColorSchema.optional(),
  /** Zoom used when zooming to a point feature. */
  pointZoom: ZoomSchema.default(16),
});

export type InfoSummaryLayer = z.infer<typeof InfoSummaryLayerSchema>;
export type InfoSummaryWidgetConfig = z.infer<typeof InfoSummaryWidgetConfigSchema>;
