import { cloneJson } from './clone.ts';

/** A widget's raw `config` object, before validation. */
export type RawWidgetConfig = Record<string, unknown>;

/**
 * How a widget's config format has changed. `version` is the current format;
 * `migrations[n]` upgrades a config from version `n` to `n + 1`. Instances
 * without `version` in `app.json` are at version 1.
 *
 * Bump the version and add a step when a change would make existing configs
 * invalid or change what they mean. Adding an optional setting with a
 * default needs neither. Steps are pure and never edited once released.
 */
export interface WidgetConfigVersioning {
  version: number;
  migrations?: Readonly<Record<number, (config: RawWidgetConfig) => RawWidgetConfig>>;
}

/** Version of a widget config when an instance does not say. */
export const INITIAL_WIDGET_CONFIG_VERSION = 1;

export type WidgetMigrationResult =
  | { success: true; config: unknown; version: number }
  /** The config was written by a newer version of the widget. */
  | { success: false; reason: 'newer'; version: number }
  /** No step upgrades the config from `version`. */
  | { success: false; reason: 'missing-step'; version: number };

/**
 * Upgrades a widget config from version `from` to the widget's current
 * version. The input is never modified. A config that is not an object is
 * returned as it is, for the widget's schema to report.
 */
export function migrateWidgetConfig(
  config: unknown,
  from: number | undefined,
  versioning: WidgetConfigVersioning | undefined,
): WidgetMigrationResult {
  const target = versioning?.version ?? INITIAL_WIDGET_CONFIG_VERSION;
  const version = from ?? INITIAL_WIDGET_CONFIG_VERSION;
  if (version > target) return { success: false, reason: 'newer', version };
  if (version === target || typeof config !== 'object' || config === null || Array.isArray(config)) {
    return { success: true, config, version: target };
  }

  let current = cloneJson(config as RawWidgetConfig);
  for (let step = version; step < target; step++) {
    const migrate = versioning?.migrations?.[step];
    if (!migrate) return { success: false, reason: 'missing-step', version: step };
    current = migrate(current);
  }
  return { success: true, config: current, version: target };
}
