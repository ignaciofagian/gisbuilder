import { z } from 'zod';
import { CssColorSchema, ZoomSchema } from './common.ts';

/**
 * A MapLibre style layer without `source` (the viewer injects it).
 * `id` is local to the layer; the viewer prefixes it to make it globally unique.
 * Paint/layout values are validated by MapLibre itself at runtime.
 */
export const StyleLayerSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum(['fill', 'line', 'circle', 'symbol', 'fill-extrusion', 'heatmap']),
    filter: z.unknown().optional(),
    minzoom: ZoomSchema.optional(),
    maxzoom: ZoomSchema.optional(),
    paint: z.record(z.string(), z.unknown()).optional(),
    layout: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();

export const LegendSymbolSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('fill'),
    color: CssColorSchema,
    outlineColor: CssColorSchema.optional(),
    outlineWidth: z.number().nonnegative().optional(),
  }),
  z.object({
    type: z.literal('line'),
    color: CssColorSchema,
    width: z.number().nonnegative().default(2),
    dashArray: z.array(z.number()).optional(),
  }),
  z.object({
    type: z.literal('circle'),
    color: CssColorSchema,
    radius: z.number().nonnegative().default(6),
    outlineColor: CssColorSchema.optional(),
    outlineWidth: z.number().nonnegative().optional(),
  }),
  z.object({
    type: z.literal('image'),
    url: z.string().min(1),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
]);

export const LegendItemSchema = z.object({
  label: z.string(),
  symbol: LegendSymbolSchema,
});

export const LegendSchema = z.object({
  /** Optional heading, e.g. the field a renderer classifies by. */
  title: z.string().optional(),
  items: z.array(LegendItemSchema).default([]),
});

export const FieldFormatSchema = z.object({
  digits: z.number().int().min(0).max(20).optional(),
  grouping: z.boolean().optional(),
  dateStyle: z.enum(['short', 'medium', 'long', 'full']).optional(),
  timeStyle: z.enum(['short', 'medium', 'long', 'full']).optional(),
});

export const PopupFieldSchema = z.object({
  field: z.string().min(1),
  label: z.string().optional(),
  type: z.enum(['string', 'number', 'date', 'url']).default('string'),
  format: FieldFormatSchema.optional(),
});

export const PopupSchema = z.object({
  /** Title template. `{FIELD}` placeholders are replaced by attribute values. */
  title: z.string().optional(),
  fields: z.array(PopupFieldSchema).default([]),
  /** HTML template with `{FIELD}` placeholders. Sanitized before rendering. */
  description: z.string().optional(),
});

export type StyleLayer = z.infer<typeof StyleLayerSchema>;
export type LegendSymbol = z.infer<typeof LegendSymbolSchema>;
export type LegendSymbolInput = z.input<typeof LegendSymbolSchema>;
export type LegendItem = z.infer<typeof LegendItemSchema>;
export type Legend = z.infer<typeof LegendSchema>;
export type LegendInput = z.input<typeof LegendSchema>;
export type FieldFormat = z.infer<typeof FieldFormatSchema>;
export type PopupField = z.infer<typeof PopupFieldSchema>;
export type Popup = z.infer<typeof PopupSchema>;
export type PopupInput = z.input<typeof PopupSchema>;
