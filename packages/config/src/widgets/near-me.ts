import { z } from 'zod';
import { CssColorSchema, IdSchema } from '../schema/common.ts';
import { NOMINATIM_URL, SearchSourceSchema } from './search.ts';

/** Units the search distance is chosen and shown in. */
export const DistanceUnitSchema = z.enum(['meters', 'kilometers', 'feet', 'miles']);

/** How the user picks the search distance. */
export const DistanceInputSchema = z.enum(['slider', 'number', 'slider-and-number']);

/** A layer whose features are listed by distance. */
export const NearMeLayerSchema = z.object({
  /** An `arcgis-feature` or `geojson` layer, or an `arcgis-map-image` layer plus `sublayer`. */
  layerId: IdSchema,
  /** Sub-layer id of an `arcgis-map-image` layer (queried at `<service>/<sublayer>`). */
  sublayer: z.number().int().min(0).optional(),
  /** Heading of the layer's results. The layer title when omitted. */
  title: z.string().optional(),
  /** Result title template with `{FIELD}` placeholders. The layer popup title, or the first field, when omitted. */
  resultTitle: z.string().optional(),
});

export const NearMeWidgetConfigSchema = z
  .object({
    layers: z.array(NearMeLayerSchema).min(1),
    /** Short help text shown above the location search. */
    description: z.string().optional(),
    unit: DistanceUnitSchema.default('kilometers'),
    /** Distance searched at first, in `unit`. */
    defaultDistance: z.number().positive().default(1),
    /** Largest distance the user can choose, in `unit`. */
    maxDistance: z.number().positive().default(10),
    distanceInput: DistanceInputSchema.default('slider-and-number'),
    /**
     * Search around the location. When off, the distance cannot be chosen and
     * only features at the location itself (e.g. the polygons containing it) are listed.
     */
    proximitySearch: z.boolean().default(true),
    /** Draw the searched circle on the map. */
    showBuffer: z.boolean().default(true),
    /** Maximum number of features listed per layer, nearest first. Every feature found when omitted. */
    maxResults: z.number().int().positive().optional(),
    /** Where addresses and places are searched, as in the Search widget. */
    sources: z
      .array(SearchSourceSchema)
      .default([{ type: 'nominatim', url: NOMINATIM_URL, maxResults: 6, searchInMapExtent: false }]),
    /** Offer searching around the user's current position. */
    locate: z.boolean().default(true),
    /** Offer picking the location with a click on the map. */
    mapClick: z.boolean().default(true),
    /** Show the number of features found in each layer. */
    showCounts: z.boolean().default(true),
    /** List the layers that have no feature within the distance too. */
    showEmptyLayers: z.boolean().default(false),
    /** Message shown when nothing is found. A translated default when omitted. */
    noResultsMessage: z.string().optional(),
    /** Add a link to OpenStreetMap directions from the location to each result. */
    directions: z.boolean().default(false),
    /** Color of the searched point, the circle and the highlighted result. The theme's primary color when omitted. */
    highlightColor: CssColorSchema.optional(),
    /** Open the popup of a result when it is picked from the list. */
    showPopup: z.boolean().default(true),
    /** Fit the map to the searched circle after a search. */
    zoomToResults: z.boolean().default(true),
  })
  .refine((config) => config.defaultDistance <= config.maxDistance, {
    message: 'The default distance cannot be larger than the maximum distance',
    path: ['defaultDistance'],
  });

export type DistanceUnit = z.infer<typeof DistanceUnitSchema>;
export type DistanceInput = z.infer<typeof DistanceInputSchema>;
export type NearMeLayer = z.infer<typeof NearMeLayerSchema>;
export type NearMeWidgetConfig = z.infer<typeof NearMeWidgetConfigSchema>;
export type NearMeWidgetConfigInput = z.input<typeof NearMeWidgetConfigSchema>;
