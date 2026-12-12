import type { LibraryApp } from '~/state/library';

/** Where an app stands: never published, published as is, or edited since it was published. */
export type AppStatus = 'draft' | 'published' | 'changed';

export type SortKey = 'title' | 'status' | 'updatedAt' | 'createdAt';
export type SortDirection = 'asc' | 'desc';
export interface SortState {
  key: SortKey;
  direction: SortDirection;
}
export type StatusFilter = 'all' | 'published' | 'draft';

export const DEFAULT_SORT: SortState = { key: 'updatedAt', direction: 'desc' };

export function appStatus(app: LibraryApp): AppStatus {
  if (!app.publishedAt) return 'draft';
  return Date.parse(app.updatedAt) > Date.parse(app.publishedAt) ? 'changed' : 'published';
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const STATUS_ORDER: Record<AppStatus, number> = { published: 0, changed: 1, draft: 2 };

/** Keeps the apps whose title or id holds every word of the query, in the status asked for. */
export function filterApps(apps: readonly LibraryApp[], query: string, status: StatusFilter): LibraryApp[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return apps.filter((app) => {
    if (status === 'published' && !app.publishedAt) return false;
    if (status === 'draft' && app.publishedAt) return false;
    const text = `${app.title} ${app.id}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Sorts a copy; ties fall back to the most recently edited, then the title, so the order is stable. */
export function sortApps(apps: readonly LibraryApp[], { key, direction }: SortState): LibraryApp[] {
  const sign = direction === 'asc' ? 1 : -1;
  const compare = (a: LibraryApp, b: LibraryApp): number => {
    switch (key) {
      case 'title':
        return collator.compare(a.title, b.title);
      case 'status':
        return STATUS_ORDER[appStatus(a)] - STATUS_ORDER[appStatus(b)];
      case 'updatedAt':
      case 'createdAt':
        return Date.parse(a[key]) - Date.parse(b[key]);
    }
  };
  return [...apps].sort(
    (a, b) =>
      sign * compare(a, b) ||
      Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
      collator.compare(a.title, b.title),
  );
}

/**
 * The sort after clicking a column header: the same column flips its
 * direction; another starts newest first for dates and A to Z otherwise.
 */
export function nextSort(current: SortState, key: SortKey): SortState {
  if (current.key === key) return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  return { key, direction: key === 'updatedAt' || key === 'createdAt' ? 'desc' : 'asc' };
}

const SORT_KEYS: readonly SortKey[] = ['title', 'status', 'updatedAt', 'createdAt'];

/** Reads a sort saved by {@link serializeSort}, or the default. */
export function parseSort(value: string | null): SortState {
  const [key, direction] = (value ?? '').split(':');
  return SORT_KEYS.includes(key as SortKey) && (direction === 'asc' || direction === 'desc')
    ? { key: key as SortKey, direction }
    : DEFAULT_SORT;
}

export function serializeSort({ key, direction }: SortState): string {
  return `${key}:${direction}`;
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "just now", "5 minutes ago", "yesterday", "3 weeks ago"... */
export function relativeTime(date: string, now: Date = new Date()): string {
  const seconds = (Date.parse(date) - now.getTime()) / 1000;
  if (Math.abs(seconds) < 60) return 'just now';
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

const SORT_STORAGE_KEY = 'gisbuilder.library.sort';

/** The sort chosen last time in this browser, or the default. */
export function readSavedSort(): SortState {
  try {
    return parseSort(localStorage.getItem(SORT_STORAGE_KEY));
  } catch {
    return DEFAULT_SORT;
  }
}

export function saveSort(sort: SortState): void {
  try {
    localStorage.setItem(SORT_STORAGE_KEY, serializeSort(sort));
  } catch {
    // Storage disabled: the sort just isn't remembered.
  }
}
