import { z } from 'zod';
import { CssColorSchema } from '../schema/common.ts';
import { UnitSystemSchema } from './measure.ts';

export const DrawToolSchema = z.enum(['point', 'line', 'polygon', 'rectangle', 'circle', 'freehand', 'text']);

/** Style applied to new shapes; the user can change it in the widget. */
export const DrawStyleSchema = z.object({
  /** Hex color (`#rrggbb`) of strokes, fills, markers and text. */
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Draw colors must be #rrggbb hex colors')
    .default('#e11d48'),
  /** Stroke width in pixels. */
  width: z.number().min(0.5).max(20).default(3),
  /** Fill opacity of polygons, rectangles and circles. */
  fillOpacity: z.number().min(0).max(1).default(0.25),
  /** Marker diameter in pixels. */
  markerSize: z.number().min(2).max(40).default(10),
  /** Text size in pixels. */
  textSize: z.number().min(6).max(48).default(14),
});

export const DrawWidgetConfigSchema = z.object({
  tools: z
    .array(DrawToolSchema)
    .min(1)
    .default(['point', 'line', 'polygon', 'rectangle', 'circle', 'freehand', 'text']),
  defaultStyle: DrawStyleSchema.default({
    color: '#e11d48',
    width: 3,
    fillOpacity: 0.25,
    markerSize: 10,
    textSize: 14,
  }),
  /** Swatches offered in the color picker (in addition to a free color input). */
  palette: z
    .array(CssColorSchema)
    .default(['#e11d48', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#1f2937']),
  /** Initial state of the "show measurements" option. */
  showMeasurements: z.boolean().default(false),
  defaultUnitSystem: UnitSystemSchema.default('metric'),
  /** Allow exporting and importing drawings as GeoJSON. */
  allowExport: z.boolean().default(true),
  allowImport: z.boolean().default(true),
});

export type DrawTool = z.infer<typeof DrawToolSchema>;
export type DrawStyle = z.infer<typeof DrawStyleSchema>;
export type DrawWidgetConfig = z.infer<typeof DrawWidgetConfigSchema>;
