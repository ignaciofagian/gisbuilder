import { z } from 'zod';

export const ARCGIS_WORLD_GEOCODER_URL =
  'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer';
export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';

export const SearchSourceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('arcgis-geocoder'),
    title: z.string().default('Address'),
    url: z.string().url().default(ARCGIS_WORLD_GEOCODER_URL),
    maxResults: z.number().int().positive().default(6),
    /** ISO 3166 country code(s), comma separated. */
    countryCode: z.string().optional(),
  }),
  z.object({
    type: z.literal('nominatim'),
    title: z.string().default('Places'),
    url: z.string().url().default(NOMINATIM_URL),
    maxResults: z.number().int().positive().default(6),
    countryCodes: z.string().optional(),
  }),
  z.object({
    type: z.literal('layer'),
    title: z.string().min(1),
    /** Id of an `arcgis-feature` layer of the app. */
    layerId: z.string().min(1),
    searchFields: z.array(z.string()).min(1),
    displayField: z.string().min(1),
    exactMatch: z.boolean().default(false),
    maxResults: z.number().int().positive().default(6),
  }),
]);

export const SearchWidgetConfigSchema = z.object({
  placeholder: z.string().default('Search...'),
  minChars: z.number().int().min(1).default(3),
  resultZoom: z.number().min(0).max(24).default(16),
  sources: z
    .array(SearchSourceSchema)
    .default([{ type: 'nominatim', title: 'Places', url: NOMINATIM_URL, maxResults: 6 }]),
});

export type SearchSource = z.infer<typeof SearchSourceSchema>;
export type SearchSourceInput = z.input<typeof SearchSourceSchema>;
export type SearchWidgetConfig = z.infer<typeof SearchWidgetConfigSchema>;
