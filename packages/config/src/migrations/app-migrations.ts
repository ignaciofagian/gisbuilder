import { cloneJson } from './clone.ts';
import { CURRENT_SCHEMA_VERSION } from '../schema/app.ts';

/** A raw `app.json` document, as read from disk, before validation. */
export type RawAppConfig = Record<string, unknown>;

/**
 * One step that upgrades a raw `app.json` from `from` to `from + 1`.
 *
 * Steps are pure: they receive a copy of the document and return the
 * upgraded one (the runner sets `schemaVersion`). A step is never edited once
 * released: a later change to the format is a new step.
 */
export interface AppMigration {
  from: number;
  /** One line for logs and release notes, e.g. "Rename layout.side to layout.panelSide". */
  description: string;
  migrate: (document: RawAppConfig) => RawAppConfig;
}

/**
 * Every format change since schema version 1, oldest first. Version 1 is the
 * first public format, so the list starts empty.
 *
 * Bump `CURRENT_SCHEMA_VERSION` and add a step here when a change would make
 * existing files invalid or change what they mean: a renamed, moved or
 * removed property, a new required property, or a new meaning for an existing
 * value. Adding an optional property with a default needs neither.
 */
export const APP_MIGRATIONS: readonly AppMigration[] = [];

export type AppMigrationResult =
  | {
      success: true;
      document: unknown;
      /** Version of the input, or `undefined` when it has none (validation reports it). */
      from: number | undefined;
      to: number | undefined;
      /** Descriptions of the steps applied, in order. */
      applied: string[];
    }
  | { success: false; issues: string[] };

function isRecord(value: unknown): value is RawAppConfig {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Upgrades a raw `app.json` to the current schema version, step by step. The
 * input is never modified. Input that is not a document, or has no valid
 * `schemaVersion`, is returned as it is, for validation to report. A file
 * made by a newer GisBuilder fails with a clear message instead of a list of
 * schema errors.
 */
export function migrateAppConfig(
  input: unknown,
  migrations: readonly AppMigration[] = APP_MIGRATIONS,
  target: number = CURRENT_SCHEMA_VERSION,
): AppMigrationResult {
  const version = isRecord(input) ? input.schemaVersion : undefined;
  if (!isRecord(input) || typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { success: true, document: input, from: undefined, to: undefined, applied: [] };
  }
  if (version > target) {
    return {
      success: false,
      issues: [
        `schemaVersion: this app was made for schema version ${version}, and this version of GisBuilder reads up to ${target}. Update GisBuilder to open it.`,
      ],
    };
  }

  let document: RawAppConfig = input;
  const applied: string[] = [];
  for (let from = version; from < target; from++) {
    const step = migrations.find((migration) => migration.from === from);
    if (!step) {
      return { success: false, issues: [`schemaVersion: no migration from schema version ${from}`] };
    }
    document = { ...step.migrate(cloneJson(document)), schemaVersion: from + 1 };
    applied.push(step.description);
  }
  return { success: true, document, from: version, to: target, applied };
}
