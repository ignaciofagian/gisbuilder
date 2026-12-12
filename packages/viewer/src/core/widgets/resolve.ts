import { formatIssues, migrateWidgetConfig, type WidgetInstance } from '@ignaciofagian/gisbuilder-config';
import { CORE_NAMESPACE, widgetText, type I18n } from '../i18n/i18n';
import type { WidgetRegistry } from './registry';
import type { WidgetDefinition } from './types';

export type ResolvedWidget =
  | { status: 'ok'; instance: WidgetInstance; definition: WidgetDefinition; config: unknown; title: string }
  | {
      status: 'error';
      instance: WidgetInstance;
      definition?: WidgetDefinition;
      title: string;
      error: string;
    };

type ErrorKey = 'unknownType' | 'unsupportedPlacement' | 'invalidConfig' | 'newerConfig' | 'unmigratedConfig';

const ENGLISH_ERRORS: Record<ErrorKey, (values: Record<string, string>) => string> = {
  unknownType: ({ type }) => `Unknown widget type "${type}"`,
  unsupportedPlacement: ({ type, placement }) =>
    `Widget "${type}" does not support the "${placement}" placement`,
  invalidConfig: ({ issues }) => `Invalid config: ${issues}`,
  newerConfig: ({ version }) =>
    `Made with a newer version of this widget (settings version ${version}). Update GisBuilder to use it.`,
  unmigratedConfig: ({ version }) => `Cannot upgrade the settings from version ${version}`,
};

/**
 * Whether a widget can render in a placement. A `map-button` opens the widget
 * in a panel of its own, so every widget that renders in a panel supports it.
 */
export function supportsPlacement(
  definition: Pick<WidgetDefinition, 'placements'>,
  placement: WidgetInstance['placement']['type'],
): boolean {
  if (definition.placements.includes(placement)) return true;
  return placement === 'map-button' && definition.placements.includes('panel');
}

/**
 * Matches widget instances with their definitions and validates each
 * instance config against the widget's own schema. Problems are isolated to
 * the failing widget instead of breaking the whole app.
 *
 * With an i18n instance, default titles come from each widget's translations
 * (key `title`) and errors are translated; an instance `title` always wins.
 */
export function resolveWidgets(
  instances: readonly WidgetInstance[],
  registry: WidgetRegistry,
  i18n?: I18n,
): ResolvedWidget[] {
  const message = (key: ErrorKey, values: Record<string, string>): string =>
    i18n ? i18n.t(`widgetHost.${key}`, { ns: CORE_NAMESPACE, ...values }) : ENGLISH_ERRORS[key](values);

  return instances
    .filter((instance) => instance.enabled)
    .map((instance): ResolvedWidget => {
      const definition = registry.get(instance.type);
      const defaultTitle = definition && i18n ? widgetText(i18n, definition, 'title') : definition?.title;
      const title = instance.title ?? defaultTitle ?? instance.type;
      if (!definition) {
        return { status: 'error', instance, title, error: message('unknownType', { type: instance.type }) };
      }
      if (!supportsPlacement(definition, instance.placement.type)) {
        return {
          status: 'error',
          instance,
          definition,
          title,
          error: message('unsupportedPlacement', { type: instance.type, placement: instance.placement.type }),
        };
      }
      const migrated = migrateWidgetConfig(instance.config, instance.version, definition.versioning);
      if (!migrated.success) {
        return {
          status: 'error',
          instance,
          definition,
          title,
          error: message(migrated.reason === 'newer' ? 'newerConfig' : 'unmigratedConfig', {
            version: String(migrated.version),
          }),
        };
      }
      const parsed = definition.configSchema.safeParse(migrated.config);
      if (!parsed.success) {
        return {
          status: 'error',
          instance,
          definition,
          title,
          error: message('invalidConfig', { issues: formatIssues(parsed.error).join('; ') }),
        };
      }
      return { status: 'ok', instance, definition, config: parsed.data, title };
    });
}
