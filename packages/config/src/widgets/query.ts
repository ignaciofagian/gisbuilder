import { z } from 'zod';
import { CssColorSchema, IdSchema, ZoomSchema } from '../schema/common.ts';
import { refineWhereTemplate, SqlFieldNameSchema, whereTemplateShape } from './where-template.ts';

/** Spatial filters a query can offer besides "anywhere". */
export const QuerySpatialFilterSchema = z.enum(['extent', 'shape']);

export const QueryDefinitionSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    description: z.string().optional(),
    /** Target layer: an `arcgis-feature` or `geojson` layer, or an `arcgis-map-image` layer plus `sublayer`. */
    layerId: IdSchema,
    /** Sub-layer id of an `arcgis-map-image` target (queried at `<service>/<sublayer>`). */
    sublayer: z.number().int().min(0).optional(),
    ...whereTemplateShape,
    /** Spatial filters offered to the user. Empty: the query always runs on the whole layer. */
    spatialFilters: z.array(QuerySpatialFilterSchema).default([]),
    /** Fields returned (and exported). */
    outFields: z.array(SqlFieldNameSchema.or(z.literal('*'))).default(['*']),
    /** Result title template with `{FIELD}` placeholders, e.g. `{STATE_NAME} ({STATE_ABBR})`. First field when omitted. */
    resultTitle: z.string().optional(),
    /** Fields shown under each result title. None when omitted. */
    resultFields: z.array(z.string()).default([]),
    /** Maximum number of features returned. */
    maxResults: z.number().int().positive().default(1000),
  })
  .superRefine(refineWhereTemplate);

export const QueryWidgetConfigSchema = z.object({
  queries: z.array(QueryDefinitionSchema).min(1),
  /** Color of the result layer. The theme's primary color when omitted. */
  highlightColor: CssColorSchema.optional(),
  /** Fill opacity of polygon results. */
  fillOpacity: z.number().min(0).max(1).default(0.25),
  /** Zoom to all results after a query runs. */
  zoomToResults: z.boolean().default(true),
  /** Zoom used when zooming to a single point result. */
  pointZoom: ZoomSchema.default(16),
  /** Offer exporting the results to CSV. */
  exportCsv: z.boolean().default(true),
  /** Keep the result layer on the map when the panel is closed. */
  keepResultsOnClose: z.boolean().default(true),
});

export type QuerySpatialFilter = z.infer<typeof QuerySpatialFilterSchema>;
export type QueryDefinition = z.infer<typeof QueryDefinitionSchema>;
export type QueryWidgetConfig = z.infer<typeof QueryWidgetConfigSchema>;
