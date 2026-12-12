import { z } from 'zod';
import { IdSchema } from '../schema/common.ts';

export const TimeUnitSchema = z.enum(['seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'years']);

/** A date (`2024-05-01`) or a date and time (`2024-05-01T12:00:00Z`), as understood by `Date.parse`. */
const DateTimeSchema = z
  .string()
  .min(1)
  .refine(
    (value) => !Number.isNaN(Date.parse(value)),
    'Expected a date such as 2024-05-01 or 2024-05-01T12:00:00Z',
  );

/** One layer filtered by the time slider. */
export const TimeSliderLayerSchema = z.object({
  /** An `arcgis-feature` layer, or an `arcgis-map-image` layer plus `sublayer`. */
  layerId: IdSchema,
  /** Sub-layer id of an `arcgis-map-image` layer. */
  sublayer: z.number().int().min(0).optional(),
  /** Date field with the start time of each feature. Read from the layer's time settings when omitted. */
  startField: z.string().min(1).optional(),
  /** Date field with the end time of each feature, for features that last a period. */
  endField: z.string().min(1).optional(),
});

/**
 * Plays time-aware layers through time: a slider over a time extent, split in
 * steps, that shows only the features of the current step (or, in
 * `cumulative` mode, every feature up to it).
 */
export const TimeSliderWidgetConfigSchema = z.object({
  /** Layers filtered by time. Every ArcGIS layer with time settings when omitted. */
  layers: z.array(TimeSliderLayerSchema).optional(),
  /** Start of the time extent. The earliest time of the layers when omitted. */
  start: DateTimeSchema.optional(),
  /** End of the time extent. The latest time of the layers when omitted. */
  end: DateTimeSchema.optional(),
  /** Length of each step. The layers' default interval when omitted, else about 10 steps. */
  interval: z.object({ value: z.number().positive(), unit: TimeUnitSchema }).optional(),
  /** `window`: features of the current step only. `cumulative`: every feature from the start up to it. */
  mode: z.enum(['window', 'cumulative']).default('window'),
  /** Time each step is shown while playing, in milliseconds. */
  playSpeed: z.number().int().min(100).max(60_000).default(1000),
  /** Start again from the beginning after the last step. */
  loop: z.boolean().default(true),
  /** Start playing as soon as the map loads. */
  autoPlay: z.boolean().default(false),
});

export type TimeUnit = z.infer<typeof TimeUnitSchema>;
export type TimeSliderLayer = z.infer<typeof TimeSliderLayerSchema>;
export type TimeSliderWidgetConfig = z.infer<typeof TimeSliderWidgetConfigSchema>;
export type TimeSliderWidgetConfigInput = z.input<typeof TimeSliderWidgetConfigSchema>;
