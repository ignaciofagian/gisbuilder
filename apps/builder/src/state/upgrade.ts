import {
  migrateAppConfig,
  migrateWidgetConfig,
  type AppConfigInput,
  type WidgetInstanceInput,
} from '@ignaciofagian/gisbuilder-config';
import type { WidgetRegistry } from '@/core/widgets/registry';

/**
 * Brings a document to the current formats when the builder opens it: the
 * app schema version first, then each widget's config version. Saving then
 * writes the current formats, so older files are upgraded once.
 *
 * What cannot be upgraded (a file or a widget made by a newer GisBuilder) is
 * left as it is, for validation to report.
 */
export function upgradeDocument(document: AppConfigInput, widgets: WidgetRegistry): AppConfigInput {
  const app = migrateAppConfig(document);
  const upgraded = app.success ? (app.document as AppConfigInput) : document;
  if (!upgraded.widgets?.length) return upgraded;

  let changed = false;
  const nextWidgets = upgraded.widgets.map((instance): WidgetInstanceInput => {
    const versioning = widgets.get(instance.type)?.versioning;
    if (!versioning) return instance;
    const result = migrateWidgetConfig(instance.config ?? {}, instance.version, versioning);
    if (!result.success || result.version === (instance.version ?? 1)) return instance;
    changed = true;
    return { ...instance, version: result.version, config: result.config as WidgetInstanceInput['config'] };
  });
  return changed ? { ...upgraded, widgets: nextWidgets } : upgraded;
}

/**
 * Checks that a file can be opened by this version of GisBuilder, with a
 * message the user can act on when it was made by a newer one.
 */
export function assertReadableVersion(document: unknown): void {
  const result = migrateAppConfig(document);
  if (!result.success) throw new Error(result.issues.join('\n').replace(/^schemaVersion: /, ''));
}
