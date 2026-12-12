import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { LibraryApp } from '~/state/library';
import { appStatus, relativeTime, type AppStatus, type SortKey, type SortState } from './library-table';
import { RowMenu, type RowActions } from './RowMenu';

const dateTime = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

const STATUS_LABEL: Record<AppStatus, string> = {
  published: 'Published',
  changed: 'Unpublished changes',
  draft: 'Draft',
};

const SORT_LABEL: Record<SortKey, string> = {
  title: 'name',
  status: 'status',
  updatedAt: 'last edit',
  createdAt: 'creation date',
};

function StatusBadge({ status }: { status: AppStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        status === 'published' &&
          'border-emerald-600/25 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400',
        status === 'changed' && 'border-amber-600/25 bg-amber-500/10 text-amber-700 dark:text-amber-400',
        status === 'draft' && 'text-muted-foreground',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full',
          status === 'published' && 'bg-emerald-600',
          status === 'changed' && 'bg-amber-500',
          status === 'draft' && 'bg-muted-foreground/60',
        )}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

/** A column header that sorts the table, announcing its order to screen readers. */
function SortHeader({
  label,
  column,
  sort,
  onSort,
  className,
}: {
  label: string;
  column: SortKey;
  sort: SortState;
  onSort: (column: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === column;
  const Icon = !active ? ArrowUpDownIcon : sort.direction === 'asc' ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-2 py-2 text-left font-medium', className)}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm px-1 py-0.5 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
          active && 'text-foreground',
        )}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'opacity-40')} />
      </button>
    </th>
  );
}

function DateCell({ value, className }: { value: string; className?: string }) {
  return (
    <td className={cn('px-3 py-2.5 whitespace-nowrap text-muted-foreground', className)}>
      <time dateTime={value} title={dateTime.format(new Date(value))}>
        {relativeTime(value)}
      </time>
    </td>
  );
}

export interface LibraryTableProps {
  rows: readonly LibraryApp[];
  sort: SortState;
  onSort: (column: SortKey) => void;
  isBusy: (app: LibraryApp) => boolean;
  onOpen: (app: LibraryApp) => void;
  actionsFor: (app: LibraryApp) => RowActions;
  /** Shown in the empty table when no app matches the search or filter. */
  emptyMessage: string;
  onClearFilters: () => void;
}

/** The apps as a table: sortable columns, the status of each app, and its actions. */
export function LibraryTable({
  rows,
  sort,
  onSort,
  isBusy,
  onOpen,
  actionsFor,
  emptyMessage,
  onClearFilters,
}: LibraryTableProps) {
  return (
    <div className="max-h-[26rem] overflow-auto rounded-xl border bg-background shadow-xs">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Your apps, sorted by {SORT_LABEL[sort.key]}</caption>
        <thead className="sticky top-0 z-10 border-b bg-muted/80 text-xs text-muted-foreground backdrop-blur">
          <tr>
            <SortHeader label="Name" column="title" sort={sort} onSort={onSort} className="pl-3" />
            <SortHeader label="Status" column="status" sort={sort} onSort={onSort} />
            <SortHeader label="Edited" column="updatedAt" sort={sort} onSort={onSort} />
            <SortHeader
              label="Created"
              column="createdAt"
              sort={sort}
              onSort={onSort}
              className="hidden md:table-cell"
            />
            <th scope="col" className="w-0 px-3 py-2">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((app) => {
            const status = appStatus(app);
            const busy = isBusy(app);
            return (
              <tr key={app.id} className={cn('hover:bg-muted/40', busy && 'opacity-60')}>
                <td className="w-full max-w-0 py-2.5 pr-2 pl-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpen(app)}
                    title={app.title}
                    className="block max-w-full truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    {app.title || 'Untitled app'}
                  </button>
                  <span className="block truncate font-mono text-xs text-muted-foreground">{app.id}</span>
                </td>
                <td className="px-3 py-2.5">
                  <StatusBadge status={status} />
                </td>
                <DateCell value={app.updatedAt} />
                <DateCell value={app.createdAt} className="hidden md:table-cell" />
                <td className="py-2.5 pr-3 pl-2">
                  <div className="flex items-center justify-end gap-1">
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onOpen(app)}>
                      Open
                    </Button>
                    <RowMenu app={app} status={status} disabled={busy} {...actionsFor(app)} />
                  </div>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                {emptyMessage}{' '}
                <Button variant="link" size="sm" className="h-auto p-0" onClick={onClearFilters}>
                  <XIcon /> Clear filters
                </Button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
