import { z } from 'zod';

export const PaperSizeSchema = z.enum(['a4', 'letter', 'a3']);
export const PageOrientationSchema = z.enum(['landscape', 'portrait']);
export const PrintFormatSchema = z.enum(['pdf', 'png']);

const DpiSchema = z.number().int().min(72).max(600);

export const PrintWidgetConfigSchema = z
  .object({
    /** Initial title of the printed map. The application title when omitted. */
    defaultTitle: z.string().optional(),
    paperSizes: z.array(PaperSizeSchema).min(1).default(['a4', 'letter', 'a3']),
    /** First entry of `paperSizes` when omitted. */
    defaultPaperSize: PaperSizeSchema.optional(),
    defaultOrientation: PageOrientationSchema.default('landscape'),
    /** Resolutions offered to the user, in dots per inch. */
    dpiOptions: z.array(DpiSchema).min(1).default([96, 150, 300]),
    /** 150 when offered, otherwise the first entry of `dpiOptions`. */
    defaultDpi: DpiSchema.optional(),
    formats: z.array(PrintFormatSchema).min(1).default(['pdf', 'png']),
    /** First entry of `formats` when omitted. */
    defaultFormat: PrintFormatSchema.optional(),
    /** Initial state of the PDF options. */
    includeLegend: z.boolean().default(true),
    includeScale: z.boolean().default(true),
    includeAttribution: z.boolean().default(true),
  })
  .superRefine((config, ctx) => {
    if (config.defaultPaperSize && !config.paperSizes.includes(config.defaultPaperSize)) {
      ctx.addIssue({ code: 'custom', path: ['defaultPaperSize'], message: 'Must be one of "paperSizes"' });
    }
    if (config.defaultDpi !== undefined && !config.dpiOptions.includes(config.defaultDpi)) {
      ctx.addIssue({ code: 'custom', path: ['defaultDpi'], message: 'Must be one of "dpiOptions"' });
    }
    if (config.defaultFormat && !config.formats.includes(config.defaultFormat)) {
      ctx.addIssue({ code: 'custom', path: ['defaultFormat'], message: 'Must be one of "formats"' });
    }
  });

export type PaperSize = z.infer<typeof PaperSizeSchema>;
export type PageOrientation = z.infer<typeof PageOrientationSchema>;
export type PrintFormat = z.infer<typeof PrintFormatSchema>;
export type PrintWidgetConfig = z.infer<typeof PrintWidgetConfigSchema>;
