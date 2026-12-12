import { AppConfigSchema, migrateWidgetConfig, type AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import type { WidgetRegistry } from '@/core/widgets/registry';
import { supportsPlacement } from '@/core/widgets/resolve';
import type { Section } from '~/router';

/** The builder section where a problem can be fixed. */
export type Area = Section;

export interface Issue {
  /** Path from the root of `app.json`. */
  path: readonly (string | number)[];
  message: string;
  area: Area;
}

export function areaOf(path: readonly (string | number)[]): Area {
  const [root, child] = path;
  switch (root) {
    case 'app':
      return 'app-info';
    case 'theme':
    case 'layout':
      return 'theme';
    case 'map':
      return child === 'basemaps' || child === 'activeBasemapId' ? 'basemaps' : 'map';
    case 'layers':
    case 'layerGroups':
      return 'map';
    case 'widgets':
      return 'widgets';
    default:
      return 'app-info';
  }
}

const toPath = (path: readonly PropertyKey[]): (string | number)[] =>
  path.map((key) => (typeof key === 'symbol' ? String(key) : key));

/**
 * Validates the whole document: the app schema, then each widget's config
 * against its own schema (the app schema keeps widget configs opaque).
 */
export function validateDocument(document: AppConfigInput, widgets: WidgetRegistry): Issue[] {
  const issues: Issue[] = [];
  const add = (path: (string | number)[], message: string): void => {
    issues.push({ path, message, area: areaOf(path) });
  };

  const result = AppConfigSchema.safeParse(document);
  if (!result.success) result.error.issues.forEach((issue) => add(toPath(issue.path), issue.message));

  (document.widgets ?? []).forEach((instance, index) => {
    const definition = widgets.get(instance.type);
    if (!definition) {
      add(['widgets', index, 'type'], `Unknown widget type "${instance.type}"`);
      return;
    }
    if (!supportsPlacement(definition, instance.placement.type)) {
      add(
        ['widgets', index, 'placement'],
        `${definition.title} cannot be placed in "${instance.placement.type}"`,
      );
    }
    const migrated = migrateWidgetConfig(instance.config ?? {}, instance.version, definition.versioning);
    if (!migrated.success) {
      add(
        ['widgets', index, 'version'],
        migrated.reason === 'newer'
          ? `${definition.title} was set up with a newer version of GisBuilder`
          : `${definition.title} settings cannot be upgraded from version ${migrated.version}`,
      );
      return;
    }
    const parsed = definition.configSchema.safeParse(migrated.config);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) =>
        add(['widgets', index, 'config', ...toPath(issue.path)], issue.message),
      );
    }
  });

  return issues;
}

export function countByArea(issues: readonly Issue[]): Record<Area, number> {
  const counts: Record<Area, number> = { map: 0, basemaps: 0, widgets: 0, theme: 0, 'app-info': 0 };
  issues.forEach((issue) => counts[issue.area]++);
  return counts;
}

/** Issues under a path prefix, with the prefix removed from their paths. */
export function issuesUnder(issues: readonly Issue[], prefix: readonly (string | number)[]): Issue[] {
  return issues
    .filter((issue) => prefix.every((key, index) => issue.path[index] === key))
    .map((issue) => ({ ...issue, path: issue.path.slice(prefix.length) }));
}

/** Human-readable location of an issue, e.g. `widgets › 2 › config › queries`. */
export function describePath(path: readonly (string | number)[]): string {
  return path.length > 0 ? path.join(' › ') : 'App';
}
