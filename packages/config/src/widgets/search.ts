import { z } from 'zod';

export const ARCGIS_WORLD_GEOCODER_URL =
  'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer';
export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';

/** Settings every search source has, as in WAB's Search widget sources. */
const commonSourceFields = {
  maxResults: z.number().int().positive().default(6),
  /** Placeholder of the search box while this source is picked alone. */
  placeholder: z.string().optional(),
  /** Look only inside the part of the map on screen. */
  searchInMapExtent: z.boolean().default(false),
  /** Zoom for results of this source that are a point; the widget's `resultZoom` otherwise. */
  zoom: z.number().min(0).max(24).optional(),
};

export const SearchSourceSchema = z.discriminatedUnion('type', [
  /** An ArcGIS geocoding service (Esri's World Geocoder by default, or an organization's own locator). */
  z.object({
    type: z.literal('arcgis-geocoder'),
    /** Name shown above its results; a translated "Addresses" when unset. */
    title: z.string().optional(),
    url: z.string().url().default(ARCGIS_WORLD_GEOCODER_URL),
    /** ISO 3166 country code(s), comma separated. */
    countryCode: z.string().optional(),
    ...commonSourceFields,
  }),
  /** OpenStreetMap place search, free and without a key. */
  z.object({
    type: z.literal('nominatim'),
    /** Name shown above its results; a translated "Places" when unset. */
    title: z.string().optional(),
    url: z.string().url().default(NOMINATIM_URL),
    countryCodes: z.string().optional(),
    ...commonSourceFields,
  }),
  /**
   * Features of an ArcGIS feature layer or map service layer, found by the
   * text of some of their fields. Either one of the app's `arcgis-feature`
   * layers (`layerId`, which also gives the popup) or any layer `url`.
   */
  z
    .object({
      type: z.literal('layer'),
      title: z.string().min(1),
      layerId: z.string().min(1).optional(),
      /** REST endpoint of a feature layer or map service layer (`.../FeatureServer/0`). */
      url: z.string().url().optional(),
      searchFields: z.array(z.string()).min(1),
      /** Field shown in the results. Defaults to the first search field. */
      displayField: z.string().min(1).optional(),
      exactMatch: z.boolean().default(false),
      ...commonSourceFields,
    })
    .refine((source) => source.layerId !== undefined || source.url !== undefined, {
      message: 'Choose a layer of the app or give the URL of a layer',
      path: ['layerId'],
    }),
]);

export const SearchWidgetConfigSchema = z.object({
  /** Placeholder of the search box when it searches every source. */
  placeholder: z.string().default('Search...'),
  /** Characters typed before searching. */
  minChars: z.number().int().min(1).default(3),
  /** Zoom for results that are a point. Results with an area are fitted instead. */
  resultZoom: z.number().min(0).max(24).default(16),
  /** Open the popup of a feature found in a layer, as WAB's "show pop-up for the found feature". */
  showPopup: z.boolean().default(true),
  /** With several sources, let the user search one of them only, as WAB's source menu. */
  sourcePicker: z.boolean().default(true),
  sources: z
    .array(SearchSourceSchema)
    .default([{ type: 'nominatim', url: NOMINATIM_URL, maxResults: 6, searchInMapExtent: false }]),
});

export type SearchSource = z.infer<typeof SearchSourceSchema>;
export type SearchSourceInput = z.input<typeof SearchSourceSchema>;
export type SearchWidgetConfig = z.infer<typeof SearchWidgetConfigSchema>;
export type SearchWidgetConfigInput = z.input<typeof SearchWidgetConfigSchema>;
