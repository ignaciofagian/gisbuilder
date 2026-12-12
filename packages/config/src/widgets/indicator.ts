import { z } from 'zod';
import { CssColorSchema, IdSchema } from '../schema/common.ts';
import { ChartStatisticSchema } from './chart.ts';

/**
 * How the value is drawn:
 * - `number`: the value alone, in large type.
 * - `gauge`: a half-circle gauge filled from `min` to `max`.
 * - `bar`: a horizontal bar filled from `min` to `max`.
 */
export const IndicatorStyleSchema = z.enum(['number', 'gauge', 'bar']);

export const NumberFormatSchema = z.object({
  /** Digits after the decimal point. */
  decimals: z.number().int().min(0).max(10).default(0),
  /** Group thousands with the locale's separator. */
  digitSeparator: z.boolean().default(true),
  prefix: z.string().optional(),
  suffix: z.string().optional(),
});

/**
 * One statistic of a layer shown as a big number, a gauge or a bar, as in
 * the indicator cards of a dashboard. The value is computed by the ArcGIS
 * server when it can, so it is exact whatever the layer size.
 */
export const IndicatorWidgetConfigSchema = z
  .object({
    /** Caption shown above the value. */
    label: z.string().optional(),
    /** Measured layer: an `arcgis-feature` or `geojson` layer, or an `arcgis-map-image` layer plus `sublayer`. */
    layerId: IdSchema,
    /** Sub-layer id of an `arcgis-map-image` layer. */
    sublayer: z.number().int().min(0).optional(),
    /** Only the features matching this SQL where clause. */
    where: z.string().min(1).optional(),
    /** How the features become the value. `count` needs no field. */
    statistic: ChartStatisticSchema.default('count'),
    /** Numeric field the statistic is computed on. */
    field: z.string().min(1).optional(),
    style: IndicatorStyleSchema.default('number'),
    /** Start of the gauge or bar scale. */
    min: z.number().default(0),
    /** End of the gauge or bar scale. */
    max: z.number().optional(),
    format: NumberFormatSchema.default({ decimals: 0, digitSeparator: true }),
    /** Color of the value and of the filled part of a gauge or bar. The theme's primary color when omitted. */
    color: CssColorSchema.optional(),
    /** Which features are measured: those in the current map extent, or all of them. */
    scope: z.enum(['extent', 'all']).default('all'),
  })
  .superRefine((config, context) => {
    if (config.statistic !== 'count' && !config.field) {
      context.addIssue({
        code: 'custom',
        path: ['field'],
        message: 'Choose the field the statistic is computed on.',
      });
    }
    if (config.style !== 'number' && config.max === undefined) {
      context.addIssue({ code: 'custom', path: ['max'], message: 'Set the end of the scale.' });
    }
    if (config.max !== undefined && config.max <= config.min) {
      context.addIssue({
        code: 'custom',
        path: ['max'],
        message: 'The end of the scale must be greater than its start.',
      });
    }
  });

export type IndicatorStyle = z.infer<typeof IndicatorStyleSchema>;
export type NumberFormat = z.infer<typeof NumberFormatSchema>;
export type IndicatorWidgetConfig = z.infer<typeof IndicatorWidgetConfigSchema>;
export type IndicatorWidgetConfigInput = z.input<typeof IndicatorWidgetConfigSchema>;
