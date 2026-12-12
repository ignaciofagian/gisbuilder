import { z } from 'zod';

/** Editing permissions and attribute fields for one layer. */
export const EditLayerSchema = z.object({
  /** Id of a `geojson` or `arcgis-feature` layer of the app. */
  layerId: z.string().min(1),
  allowCreate: z.boolean().default(true),
  allowUpdate: z.boolean().default(true),
  allowDelete: z.boolean().default(true),
  /** Attribute fields shown in the form, in this order. Every editable field when omitted. */
  fields: z.array(z.string().min(1)).optional(),
});

export const EditWidgetConfigSchema = z.object({
  /**
   * Layers that can be edited. When omitted, every vector layer can be edited
   * (still limited by what each ArcGIS service allows).
   */
  layers: z.array(EditLayerSchema).optional(),
  /** Also allow editing layers added at runtime (e.g. with the add-data widget). */
  includeRuntimeLayers: z.boolean().default(true),
  /** Show the geometry toolbar (undo, vertex hints) above the attribute form. */
  toolbarVisible: z.boolean().default(true),
  /** Snap new vertices to the vertices and lines of the sketch. */
  snapping: z.boolean().default(true),
});

export type EditLayer = z.infer<typeof EditLayerSchema>;
export type EditWidgetConfig = z.infer<typeof EditWidgetConfigSchema>;
