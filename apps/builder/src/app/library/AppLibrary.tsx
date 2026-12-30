import { SearchIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  filterApps,
  nextSort,
  readSavedSort,
  saveSort,
  sortApps,
  type SortKey,
  type SortState,
  type StatusFilter,
} from './library-table';
import { LibraryTable } from './LibraryTable';
import { useAppLibrary, type LoadedApp } from './use-app-library';

const STATUS_FILTERS = [
  ['all', 'All'],
  ['published', 'Published'],
  ['draft', 'Drafts'],
] as const;

/**
 * The apps saved on the server (self-hosted server only), as a table that can
 * be searched, filtered by status and sorted by any column. Each app opens to
 * keep editing it; its menu publishes it, shows or copies where it is
 * published, downloads it as a site or deletes it.
 */
export function AppLibrary({ onOpen }: { onOpen: (app: LoadedApp) => void | Promise<void> }) {
  const { apps, error, isBusy, open, actionsFor } = useAppLibrary(onOpen);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortState>(readSavedSort);

  const rows = useMemo(
    () => (apps ? sortApps(filterApps(apps, query, status), sort) : []),
    [apps, query, status, sort],
  );

  const changeSort = (column: SortKey): void => {
    const next = nextSort(sort, column);
    setSort(next);
    saveSort(next);
  };

  if (error) return <p className="text-sm text-destructive">Your apps could not be loaded: {error}</p>;
  if (apps === null) {
    return (
      <p className="text-center text-sm text-muted-foreground" role="status">
        Loading your apps…
      </p>
    );
  }
  if (apps.length === 0) return null;

  const filtered = query.trim() !== '' || status !== 'all';
  const counts: Record<StatusFilter, number> = {
    all: apps.length,
    published: apps.filter((app) => app.publishedAt).length,
    draft: apps.filter((app) => !app.publishedAt).length,
  };

  return (
    <section aria-labelledby="library-title" className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="library-title" className="mr-auto text-sm font-semibold">
          Your apps
        </h2>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={status}
          onValueChange={(value) => {
            if (value) setStatus(value as StatusFilter);
          }}
          aria-label="Show"
        >
          {STATUS_FILTERS.map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} className="gap-1.5 px-3">
              {label}
              <span className="text-xs text-muted-foreground tabular-nums">{counts[value]}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="relative w-full sm:w-60">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search apps"
            aria-label="Search apps"
            className="h-8 pl-8"
          />
        </div>
      </div>

      <LibraryTable
        rows={rows}
        sort={sort}
        onSort={changeSort}
        isBusy={isBusy}
        onOpen={open}
        actionsFor={actionsFor}
        emptyMessage={`No apps match${query.trim() ? ` “${query.trim()}”` : ' this filter'}.`}
        onClearFilters={() => {
          setQuery('');
          setStatus('all');
        }}
      />
      {filtered && rows.length > 0 && (
        <p className="text-xs text-muted-foreground" role="status">
          Showing {rows.length} of {apps.length} apps
        </p>
      )}
    </section>
  );
}
