import { dartTheme } from './dart';
import { dashboardTheme } from './dashboard';
import { foldableTheme } from './foldable';
import { jewelryBoxTheme } from './jewelry-box';
import { launchpadTheme } from './launchpad';
import { LayoutThemeRegistry } from './registry';
import { tabTheme } from './tab';

export { LayoutThemeRegistry } from './registry';
export { LAYOUT_THEME_QUERY_PARAM, parseLayoutThemeOverride, resolveLayoutTheme } from './resolve-theme';
export * from './types';

/**
 * Registry with every built-in layout theme. To add a theme: add its id to
 * `LAYOUT_THEME_IDS` in `@ignaciofagian/gisbuilder-config`, create a folder next to these
 * with an `index.ts` exporting `defineLayoutTheme(...)` (compose it from
 * `./building-blocks`), and register it here.
 */
export function createDefaultLayoutThemeRegistry(): LayoutThemeRegistry {
  return new LayoutThemeRegistry()
    .register(foldableTheme)
    .register(launchpadTheme)
    .register(jewelryBoxTheme)
    .register(tabTheme)
    .register(dartTheme)
    .register(dashboardTheme);
}
