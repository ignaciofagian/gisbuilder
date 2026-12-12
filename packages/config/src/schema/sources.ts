import { z } from 'zod';
import { PopupSchema } from './presentation.ts';

export const GeoJsonSourceSchema = z.object({
  type: z.literal('geojson'),
  /** URL of a GeoJSON document or an inline FeatureCollection. */
  data: z.union([z.string().min(1), z.record(z.string(), z.unknown())]),
});

export const ArcGisFeatureSourceSchema = z.object({
  type: z.literal('arcgis-feature'),
  /** URL of a FeatureServer/MapServer layer, e.g. `.../FeatureServer/0`. */
  url: z.string().url(),
  where: z.string().default('1=1'),
  outFields: z.array(z.string()).default(['*']),
  /** `all` loads every feature once; `bbox` reloads features for the visible extent. */
  loadStrategy: z.enum(['all', 'bbox']).default('all'),
  /** Safety cap for the `all` strategy. */
  maxFeatures: z.number().int().positive().default(50_000),
});

export const ArcGisMapImageSourceSchema = z.object({
  type: z.literal('arcgis-map-image'),
  /** URL of a MapServer, e.g. `.../MapServer`. */
  url: z.string().url(),
  /**
   * Sub-layer ids drawn at start (leaves or group layers). The service's
   * `defaultVisibility` applies when omitted. Users can change it in the layer list.
   */
  sublayers: z.array(z.number().int()).optional(),
  /** Whether the layer list shows the service's sub-layer tree (read from the service). */
  showSublayers: z.boolean().default(true),
  /** Definition expressions keyed by sub-layer id. */
  layerDefs: z.record(z.string(), z.string()).optional(),
  format: z.enum(['png', 'png8', 'png24', 'png32', 'jpg']).default('png32'),
  tileSize: z.number().int().positive().default(512),
  /** Enables click-to-identify popups through the MapServer identify operation. */
  identify: z.boolean().default(true),
  /** Popup definitions keyed by sub-layer id. Sub-layers without one show all attributes. */
  sublayerPopups: z.record(z.string(), PopupSchema).optional(),
  /**
   * Symbology overrides keyed by sub-layer id: Esri JSON `drawingInfo`
   * (`renderer`, `transparency`, `labelingInfo`), as in a web map's
   * `layerDefinition.drawingInfo`. The server draws them through the export
   * `dynamicLayers` parameter; services without dynamic layers keep their own symbology.
   */
  sublayerDrawingInfo: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
});

export const RasterTilesSourceSchema = z.object({
  type: z.literal('raster-tiles'),
  tiles: z.array(z.string().min(1)).min(1),
  tileSize: z.number().int().positive().default(256),
  scheme: z.enum(['xyz', 'tms']).default('xyz'),
});

export const WmsSourceSchema = z.object({
  type: z.literal('wms'),
  url: z.string().url(),
  layers: z.array(z.string()).min(1),
  styles: z.array(z.string()).default([]),
  version: z.enum(['1.1.1', '1.3.0']).default('1.3.0'),
  format: z.string().default('image/png'),
  transparent: z.boolean().default(true),
  tileSize: z.number().int().positive().default(256),
});

export const VectorStyleSourceSchema = z.object({
  type: z.literal('vector-style'),
  /** URL of a MapLibre/Mapbox style or an ArcGIS VectorTileServer style (root.json). */
  styleUrl: z.string().min(1),
});

export const LayerSourceSchema = z.discriminatedUnion('type', [
  GeoJsonSourceSchema,
  ArcGisFeatureSourceSchema,
  ArcGisMapImageSourceSchema,
  RasterTilesSourceSchema,
  WmsSourceSchema,
  VectorStyleSourceSchema,
]);

/** Source types whose features are styled by the layer's `style` array. */
export const VECTOR_SOURCE_TYPES = ['geojson', 'arcgis-feature'] as const;

/** Source types that cannot be drawn without a `style` array (the others fall back to the service symbology). */
export const STYLED_SOURCE_TYPES = ['geojson'] as const;

export type LayerSource = z.infer<typeof LayerSourceSchema>;
export type LayerSourceInput = z.input<typeof LayerSourceSchema>;
export type LayerSourceType = LayerSource['type'];
export type SourceOfType<T extends LayerSourceType> = Extract<LayerSource, { type: T }>;
