import { z } from 'zod';
import { IdSchema } from '../schema/common.ts';
import { refineWhereTemplate, whereTemplateShape } from './where-template.ts';

export const FilterDefinitionSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    description: z.string().optional(),
    /** Filtered layer: `arcgis-feature`, `geojson`, or `arcgis-map-image` plus `sublayer`. */
    layerId: IdSchema,
    /**
     * Sub-layer id of an `arcgis-map-image` layer (applied through `layerDefs`).
     * When omitted, the filter applies to every sub-layer listed in the source.
     */
    sublayer: z.number().int().min(0).optional(),
    ...whereTemplateShape,
    /** Turn the filter on when the app starts (only when it needs no user values, or they all have defaults). */
    activeOnStart: z.boolean().default(false),
  })
  .superRefine(refineWhereTemplate);

/**
 * Toggleable layer filters. Active filters of the same layer are combined
 * with AND. GeoJSON layers support a subset of SQL evaluated client side
 * (comparisons, LIKE with leading/trailing `%`, IN, IS NULL, BETWEEN, AND/OR/NOT).
 */
export const FilterWidgetConfigSchema = z.object({
  filters: z.array(FilterDefinitionSchema).min(1),
  /** Show a "reset all" action. */
  allowReset: z.boolean().default(true),
  /** Remove the filters from the map when the widget is closed. */
  clearOnClose: z.boolean().default(false),
});

export type FilterDefinition = z.infer<typeof FilterDefinitionSchema>;
export type FilterWidgetConfig = z.infer<typeof FilterWidgetConfigSchema>;
