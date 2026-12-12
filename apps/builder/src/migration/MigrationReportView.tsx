import { CircleAlertIcon, CircleXIcon, InfoIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { groupIssues, type MigrationIssue, type MigrationReport } from '~/state/app-import';

const LEVELS: Record<MigrationIssue['level'], { title: string; icon: ReactNode; tone: string }> = {
  unsupported: { title: 'Not migrated', icon: <CircleXIcon />, tone: 'text-destructive' },
  warning: {
    title: 'Migrated with differences',
    icon: <CircleAlertIcon />,
    tone: 'text-amber-600 dark:text-amber-400',
  },
  info: { title: 'Notes', icon: <InfoIcon />, tone: 'text-muted-foreground' },
};

const VIA: Record<MigrationReport['via'], string> = {
  browser: 'Converted in your browser.',
  service: 'Converted by the import service.',
};

/** Counts per level, as a one-line summary. */
export function MigrationSummary({ report }: { report: MigrationReport }) {
  const groups = groupIssues(report.issues);
  if (groups.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Everything was migrated without remarks. {VIA[report.via]}
      </p>
    );
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {groups.map(({ level, issues }) => (
        <li key={level} className={cn('flex items-center gap-1.5 [&_svg]:size-4', LEVELS[level].tone)}>
          {LEVELS[level].icon}
          <span>
            {LEVELS[level].title}: <strong>{issues.length}</strong>
          </span>
        </li>
      ))}
      <li className="text-xs text-muted-foreground">{VIA[report.via]}</li>
    </ul>
  );
}

/** The migration report: what could not be migrated, what changed and other notes. */
export function MigrationReportView({ report }: { report: MigrationReport }) {
  return (
    <div className="space-y-4">
      {groupIssues(report.issues).map(({ level, issues }) => (
        <section key={level} aria-label={LEVELS[level].title}>
          <h3
            className={cn(
              'mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase [&_svg]:size-3.5',
              LEVELS[level].tone,
            )}
          >
            {LEVELS[level].icon}
            {LEVELS[level].title} ({issues.length})
          </h3>
          <ul className="divide-y rounded-lg border">
            {issues.map((issue, index) => (
              <li key={index} className="px-3 py-2 text-sm">
                <p className="font-medium">
                  {issue.subject}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">{issue.scope}</span>
                </p>
                <p className="text-muted-foreground">{issue.message}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
