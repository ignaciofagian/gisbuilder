import { z } from 'zod';
import { CssColorSchema } from './common.ts';

/**
 * Theme tokens. Every token is optional: anything omitted falls back to the
 * viewer's built-in design tokens. Tokens map 1:1 to CSS custom properties.
 */
export const ThemeColorsSchema = z
  .object({
    primary: CssColorSchema,
    primaryForeground: CssColorSchema,
    header: CssColorSchema,
    headerForeground: CssColorSchema,
    background: CssColorSchema,
    foreground: CssColorSchema,
    accent: CssColorSchema,
    accentForeground: CssColorSchema,
  })
  .partial();

export const ThemeSchema = z.object({
  mode: z.enum(['light', 'dark', 'system']).default('light'),
  /** Base corner radius in rem. */
  radius: z.number().min(0).max(2).optional(),
  colors: ThemeColorsSchema.default({}),
});

export type ThemeColors = z.infer<typeof ThemeColorsSchema>;
export type Theme = z.infer<typeof ThemeSchema>;
