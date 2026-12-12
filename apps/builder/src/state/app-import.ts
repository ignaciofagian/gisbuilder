import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { convert } from './converter';

/** One finding of the migration report, as the converter writes it. */
export interface MigrationIssue {
  level: 'info' | 'warning' | 'unsupported';
  scope: string;
  subject: string;
  message: string;
}

/** The migration report kept next to an imported app while it is edited. */
export interface MigrationReport {
  /** What was imported: the link or item id. */
  source: string;
  title: string;
  issues: readonly MigrationIssue[];
  /** Where the conversion ran: in this browser, or in the import service. */
  via: 'browser' | 'service';
}

export interface AppImport {
  config: AppConfigInput;
  report: MigrationReport;
}

/** Converts a whole Web AppBuilder app (or web map). */
export async function fetchApp(input: string, portalUrl?: string): Promise<AppImport> {
  const { config, issues, via } = await convert(input, portalUrl);
  return { config, report: { source: input, title: config.app?.title ?? 'Imported app', issues, via } };
}

export const ISSUE_LEVELS = ['unsupported', 'warning', 'info'] as const;

/** Issues grouped by level, most serious first; empty groups are left out. */
export function groupIssues(
  issues: readonly MigrationIssue[],
): { level: MigrationIssue['level']; issues: MigrationIssue[] }[] {
  return ISSUE_LEVELS.map((level) => ({
    level,
    issues: issues.filter((issue) => issue.level === level),
  })).filter((group) => group.issues.length > 0);
}
