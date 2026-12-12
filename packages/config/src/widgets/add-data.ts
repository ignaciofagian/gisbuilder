import { z } from 'zod';

/** Local file formats the add-data widget can read. */
export const AddDataFileFormatSchema = z.enum(['geojson', 'shapefile', 'kml', 'gpx', 'csv']);

/** Remote data the add-data widget can reference by URL. */
export const AddDataUrlTypeSchema = z.enum(['geojson', 'arcgis-feature']);

export const ADD_DATA_FILE_FORMATS = AddDataFileFormatSchema.options;
export const ADD_DATA_URL_TYPES = AddDataUrlTypeSchema.options;

export const AddDataWidgetConfigSchema = z.object({
  /** File formats accepted from the file picker and drag & drop. An empty list disables local files. */
  fileFormats: z.array(AddDataFileFormatSchema).default([...ADD_DATA_FILE_FORMATS]),
  /** Remote source types that can be added by URL. An empty list disables the URL option. */
  urlTypes: z.array(AddDataUrlTypeSchema).default([...ADD_DATA_URL_TYPES]),
  /** Largest accepted local file, in megabytes. */
  maxFileSizeMb: z.number().positive().max(1024).default(50),
  /** Safety cap of features loaded from ArcGIS feature layers. */
  maxFeatures: z.number().int().positive().default(50_000),
  /** Zoom to the data once it has been added. */
  zoomToData: z.boolean().default(true),
});

export type AddDataFileFormat = z.infer<typeof AddDataFileFormatSchema>;
export type AddDataUrlType = z.infer<typeof AddDataUrlTypeSchema>;
export type AddDataWidgetConfig = z.infer<typeof AddDataWidgetConfigSchema>;
