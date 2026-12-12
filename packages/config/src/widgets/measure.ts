import { z } from 'zod';

export const MeasureToolSchema = z.enum(['distance', 'area', 'location']);
export const UnitSystemSchema = z.enum(['metric', 'imperial']);

export const MeasureWidgetConfigSchema = z.object({
  /** Tools offered to the user, in display order. */
  tools: z.array(MeasureToolSchema).min(1).default(['distance', 'area', 'location']),
  defaultUnitSystem: UnitSystemSchema.default('metric'),
  /** Coordinate notation of the location tool. */
  locationFormat: z.enum(['decimal', 'dms']).default('decimal'),
  /** Decimal places of decimal-degree coordinates. */
  locationPrecision: z.number().int().min(0).max(10).default(5),
});

export type MeasureTool = z.infer<typeof MeasureToolSchema>;
export type UnitSystem = z.infer<typeof UnitSystemSchema>;
export type MeasureWidgetConfig = z.infer<typeof MeasureWidgetConfigSchema>;
