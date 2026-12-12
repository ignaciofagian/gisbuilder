import { z } from 'zod';
import { BoundsSchema, IdSchema, LngLatSchema, ZoomSchema } from './common.ts';

export const DEFAULT_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const DEFAULT_FONT_STACK = ['Noto Sans Regular'];

export const RasterBasemapSourceSchema = z.object({
  type: z.literal('raster'),
  tiles: z.array(z.string().min(1)).min(1),
  tileSize: z.number().int().positive().default(256),
  attribution: z.string().optional(),
  maxZoom: ZoomSchema.optional(),
});

/** A raster drawn beneath a style basemap's own layers, e.g. a hillshade. */
export const BasemapUnderlaySchema = z.object({
  tiles: z.array(z.string().min(1)).min(1),
  tileSize: z.number().int().positive().default(256),
  attribution: z.string().optional(),
  maxZoom: ZoomSchema.optional(),
  opacity: z.number().min(0).max(1).default(1),
});

export const StyleBasemapSourceSchema = z.object({
  type: z.literal('style'),
  /** URL of a MapLibre (or ArcGIS vector tile) style document. */
  url: z.string().min(1),
  /**
   * Rasters drawn under the style's layers (above its background), bottom
   * first. ArcGIS basemaps often combine a hillshade with a vector style.
   */
  underlays: z.array(BasemapUnderlaySchema).default([]),
});

export type BasemapUnderlay = z.infer<typeof BasemapUnderlaySchema>;

export const BasemapSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  thumbnail: z.string().optional(),
  source: z.discriminatedUnion('type', [RasterBasemapSourceSchema, StyleBasemapSourceSchema]),
});

export const InitialViewSchema = z
  .object({
    center: LngLatSchema.optional(),
    zoom: ZoomSchema.optional(),
    bounds: BoundsSchema.optional(),
    bearing: z.number().default(0),
    pitch: z.number().min(0).max(85).default(0),
  })
  .refine((view) => view.bounds !== undefined || (view.center !== undefined && view.zoom !== undefined), {
    message: 'Initial view requires either "bounds" or both "center" and "zoom"',
  });

/** An image registered in the map style (marker symbols, fill patterns...). */
export const MapImageSchema = z.object({
  id: IdSchema,
  /** Any URL the browser can load into an <img>, including data URIs and SVG. */
  url: z.string().min(1),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  pixelRatio: z.number().positive().default(1),
  sdf: z.boolean().default(false),
});

/**
 * The ArcGIS web map an app was built from or is linked to. Only a reference:
 * the layers are converted into `layers`/`layerGroups`, so the viewer never
 * needs ArcGIS. Kept so the builder can re-import it and the migrator can say
 * where an app came from.
 */
export const WebMapReferenceSchema = z.object({
  /** Portal item id of the web map. */
  itemId: z.string().regex(/^[0-9a-f]{32}$/i, 'A web map item id has 32 hexadecimal characters'),
  /** Portal the item lives in, e.g. `https://www.arcgis.com`. */
  portalUrl: z.string().url(),
  title: z.string().optional(),
  /** ISO date of the last import of its layers. */
  importedAt: z.string().optional(),
});

export const MapConfigSchema = z
  .object({
    /** The ArcGIS web map this map is linked to, if any. */
    webMap: WebMapReferenceSchema.optional(),
    initialView: InitialViewSchema,
    minZoom: ZoomSchema.optional(),
    maxZoom: ZoomSchema.optional(),
    basemaps: z.array(BasemapSchema).min(1),
    activeBasemapId: IdSchema,
    glyphs: z.string().default(DEFAULT_GLYPHS_URL),
    defaultFont: z.array(z.string()).min(1).default(DEFAULT_FONT_STACK),
    images: z.array(MapImageSchema).default([]),
  })
  .refine((map) => map.basemaps.some((basemap) => basemap.id === map.activeBasemapId), {
    message: '"activeBasemapId" must reference one of the configured basemaps',
    path: ['activeBasemapId'],
  })
  .refine((map) => map.minZoom === undefined || map.maxZoom === undefined || map.minZoom <= map.maxZoom, {
    message: '"minZoom" must not be greater than "maxZoom"',
    path: ['minZoom'],
  });

export type Basemap = z.infer<typeof BasemapSchema>;
export type BasemapInput = z.input<typeof BasemapSchema>;
export type MapImageInput = z.input<typeof MapImageSchema>;
export type InitialView = z.infer<typeof InitialViewSchema>;
export type MapImage = z.infer<typeof MapImageSchema>;
export type MapConfig = z.infer<typeof MapConfigSchema>;
export type WebMapReference = z.infer<typeof WebMapReferenceSchema>;
