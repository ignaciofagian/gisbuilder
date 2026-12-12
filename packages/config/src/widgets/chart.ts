import { z } from 'zod';
import { CssColorSchema, IdSchema } from '../schema/common.ts';

export const ChartTypeSchema = z.enum(['column', 'bar', 'line', 'pie']);
export const ChartStatisticSchema = z.enum(['count', 'sum', 'avg', 'min', 'max']);

/**
 * How the features become chart values:
 * - `category`: features grouped by `categoryField`; each group's `statistic`
 *   of `valueFields` (or its feature count).
 * - `feature`: one entry per feature, labelled by `labelField`, with the
 *   values of `valueFields`.
 * - `field`: one entry per field of `valueFields`, with its `statistic` over
 *   every feature.
 */
export const ChartModeSchema = z.enum(['category', 'feature', 'field']);

export const ChartSchema = z
  .object({
    title: z.string().min(1),
    description: z.string().optional(),
    /** Charted layer: an `arcgis-feature` or `geojson` layer, or an `arcgis-map-image` layer plus `sublayer`. */
    layerId: IdSchema,
    /** Sub-layer id of an `arcgis-map-image` layer. */
    sublayer: z.number().int().min(0).optional(),
    /** Only the features matching this SQL where clause. */
    where: z.string().min(1).optional(),
    mode: ChartModeSchema.default('category'),
    /** `category` mode: the field features are grouped by. */
    categoryField: z.string().min(1).optional(),
    /** `feature` mode: the field each feature is labelled with. */
    labelField: z.string().min(1).optional(),
    /** Numeric fields charted: one series each (`category`, `feature`) or one entry each (`field`). */
    valueFields: z.array(z.string().min(1)).default([]),
    /** How values are combined in `category` and `field` modes. `count` needs no value field. */
    statistic: ChartStatisticSchema.default('count'),
    type: ChartTypeSchema.default('column'),
    /** Order of the entries. `none` keeps the order of the data. */
    sortBy: z.enum(['value', 'label', 'none']).default('value'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    /** Entries shown; a note tells when more were left out. */
    maxEntries: z.number().int().positive().max(2000).default(25),
    /** Series colors, in order. The theme's colors when omitted. */
    colors: z.array(CssColorSchema).optional(),
    /** Show each value on its bar, point or slice. */
    showValues: z.boolean().default(false),
  })
  .superRefine((chart, context) => {
    const needsValues = chart.mode === 'feature' || chart.mode === 'field' || chart.statistic !== 'count';
    if (chart.mode === 'category' && !chart.categoryField) {
      context.addIssue({ code: 'custom', path: ['categoryField'], message: 'Choose the field to group by.' });
    }
    if (chart.mode === 'feature' && !chart.labelField) {
      context.addIssue({
        code: 'custom',
        path: ['labelField'],
        message: 'Choose the field that labels each feature.',
      });
    }
    if (needsValues && chart.valueFields.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['valueFields'],
        message: 'Choose at least one value field.',
      });
    }
  });

/**
 * Charts of layer data: counts or statistics by category, values per feature,
 * or statistics per field, as column, bar, line or pie charts. The charts
 * follow the map extent, or cover every feature.
 */
export const ChartWidgetConfigSchema = z.object({
  charts: z.array(ChartSchema).min(1),
  /** Which features are charted: those in the current map extent, or all of them. */
  scope: z.enum(['extent', 'all']).default('extent'),
});

export type ChartType = z.infer<typeof ChartTypeSchema>;
export type ChartStatistic = z.infer<typeof ChartStatisticSchema>;
export type ChartMode = z.infer<typeof ChartModeSchema>;
export type Chart = z.infer<typeof ChartSchema>;
export type ChartInput = z.input<typeof ChartSchema>;
export type ChartWidgetConfig = z.infer<typeof ChartWidgetConfigSchema>;
export type ChartWidgetConfigInput = z.input<typeof ChartWidgetConfigSchema>;
