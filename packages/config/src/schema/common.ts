import { z } from 'zod';

/** Identifier safe to use inside MapLibre source/layer ids and DOM attributes. */
export const IdSchema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z0-9_\-.]+$/, 'Ids may only contain letters, digits, "_", "-" and "."');

/** `[longitude, latitude]` in WGS84. */
export const LngLatSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

/** `[west, south, east, north]` in WGS84. */
export const BoundsSchema = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .refine(([, south, , north]) => south <= north, 'South must be lower than or equal to north');

export const ZoomSchema = z.number().min(0).max(24);

/** Any CSS color string (hex, rgb(), rgba(), hsl(), oklch(), named color). */
export const CssColorSchema = z.string().min(1);

export type LngLat = z.infer<typeof LngLatSchema>;
export type Bounds = z.infer<typeof BoundsSchema>;
