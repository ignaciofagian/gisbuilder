import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';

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
}

export interface AppImport {
  config: AppConfigInput;
  report: MigrationReport;
}

/** Converts a whole Web AppBuilder app (or web map) with the converter service next to the builder. */
export async function fetchApp(input: string, portalUrl?: string): Promise<AppImport> {
  let response: Response;
  try {
    response = await fetch('./api/app/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input, ...(portalUrl ? { portalUrl } : {}) }),
    });
  } catch {
    throw new Error('The builder server could not be reached.');
  }
  if (response.status === 404)
    throw new Error('Importing apps needs the builder server and the import service. It is not configured.');
  const body = (await response
    .json()
    .catch(() => ({ error: 'The builder server sent an unexpected answer.' }))) as {
    config?: AppConfigInput;
    issues?: MigrationIssue[];
    error?: string;
  };
  if (!response.ok || body.error || !body.config)
    throw new Error(body.error ?? `Import failed (${response.status}).`);
  return {
    config: body.config,
    report: { source: input, title: body.config.app?.title ?? 'Imported app', issues: body.issues ?? [] },
  };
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
