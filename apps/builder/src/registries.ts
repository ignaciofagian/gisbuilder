import { createDefaultLayoutThemeRegistry } from '@/themes';
import { createDefaultWidgetRegistry } from '@/widgets';

/**
 * The same registries the viewer uses. Widget components and settings pages
 * are lazy, so the builder only downloads what it opens.
 */
export const widgetRegistry = createDefaultWidgetRegistry();
export const layoutThemeRegistry = createDefaultLayoutThemeRegistry();
