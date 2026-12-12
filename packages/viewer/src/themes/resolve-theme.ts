import {
  DEFAULT_LAYOUT_THEME_ID,
  LayoutThemeIdSchema,
  type LayoutThemeId,
} from '@ignaciofagian/gisbuilder-config';
import type { LayoutThemeRegistry } from './registry';
import type { LayoutTheme } from './types';

/** Query parameter that overrides `layout.theme` at runtime, e.g. `?layoutTheme=dart` (previews). */
export const LAYOUT_THEME_QUERY_PARAM = 'layoutTheme';

export type LayoutThemeOverride =
  { status: 'none' } | { status: 'valid'; id: LayoutThemeId } | { status: 'invalid'; value: string };

/** Reads the `?layoutTheme=` override from a query string (`location.search`). */
export function parseLayoutThemeOverride(search: string): LayoutThemeOverride {
  const value = new URLSearchParams(search).get(LAYOUT_THEME_QUERY_PARAM)?.trim().toLowerCase();
  if (!value) return { status: 'none' };
  const parsed = LayoutThemeIdSchema.safeParse(value);
  return parsed.success ? { status: 'valid', id: parsed.data } : { status: 'invalid', value };
}

export interface ResolvedLayoutTheme {
  theme: LayoutTheme;
  /** Human-readable reason when the requested theme could not be used. */
  warnings: string[];
}

/**
 * Picks the theme to render: the query parameter override, then the config
 * value, then the default theme. Unknown ids fall back instead of failing.
 */
export function resolveLayoutTheme(
  registry: LayoutThemeRegistry,
  configured: LayoutThemeId,
  search = '',
): ResolvedLayoutTheme {
  const warnings: string[] = [];
  const candidates: LayoutThemeId[] = [];

  const override = parseLayoutThemeOverride(search);
  if (override.status === 'valid') candidates.push(override.id);
  if (override.status === 'invalid')
    warnings.push(`Unknown layout theme "${override.value}" in ?${LAYOUT_THEME_QUERY_PARAM}`);
  candidates.push(configured, DEFAULT_LAYOUT_THEME_ID);

  for (const id of new Set(candidates)) {
    const theme = registry.get(id);
    if (theme) return { theme, warnings };
    warnings.push(`Layout theme "${id}" is not registered`);
  }

  const [first] = registry.list();
  if (!first) throw new Error('No layout theme is registered');
  return { theme: first, warnings };
}
