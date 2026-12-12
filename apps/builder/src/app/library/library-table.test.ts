import { describe, expect, it } from 'vitest';
import type { LibraryApp } from '~/state/library';
import {
  DEFAULT_SORT,
  appStatus,
  filterApps,
  nextSort,
  parseSort,
  relativeTime,
  serializeSort,
  sortApps,
} from './library-table';

const app = (id: string, title: string, updatedAt: string, extra: Partial<LibraryApp> = {}): LibraryApp => ({
  id,
  title,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt,
  ...extra,
});

const APPS: LibraryApp[] = [
  app('rtd', 'RTD System Map', '2026-03-01T00:00:00Z', { publishedAt: '2026-03-02T00:00:00Z' }),
  app('store', 'Store openings', '2026-05-01T00:00:00Z', { publishedAt: '2026-04-01T00:00:00Z' }),
  app('covid', 'COVID-19 cases', '2026-02-01T00:00:00Z', { createdAt: '2026-02-01T00:00:00Z' }),
  app('app-10', 'App 10', '2026-01-10T00:00:00Z'),
  app('app-9', 'app 9', '2026-01-09T00:00:00Z'),
];
const ids = (apps: LibraryApp[]): string[] => apps.map((entry) => entry.id);

describe('appStatus', () => {
  it('tells drafts, published apps and apps edited since publishing apart', () => {
    expect(APPS.map(appStatus)).toEqual(['published', 'changed', 'draft', 'draft', 'draft']);
  });
});

describe('filterApps', () => {
  it('matches every word in the title or id, ignoring case', () => {
    expect(ids(filterApps(APPS, 'map rtd', 'all'))).toEqual(['rtd']);
    expect(ids(filterApps(APPS, 'COVID', 'all'))).toEqual(['covid']);
    expect(ids(filterApps(APPS, '  ', 'all'))).toHaveLength(5);
  });

  it('keeps only published apps or only drafts', () => {
    expect(ids(filterApps(APPS, '', 'published'))).toEqual(['rtd', 'store']);
    expect(ids(filterApps(APPS, '', 'draft'))).toEqual(['covid', 'app-10', 'app-9']);
  });
});

describe('sortApps', () => {
  it('sorts by last edit, newest first, by default', () => {
    expect(ids(sortApps(APPS, DEFAULT_SORT))).toEqual(['store', 'rtd', 'covid', 'app-10', 'app-9']);
  });

  it('sorts titles naturally and without regard to case', () => {
    expect(ids(sortApps(APPS, { key: 'title', direction: 'asc' }))).toEqual([
      'app-9',
      'app-10',
      'covid',
      'rtd',
      'store',
    ]);
  });

  it('sorts by status, then by last edit', () => {
    expect(ids(sortApps(APPS, { key: 'status', direction: 'asc' }))).toEqual([
      'rtd',
      'store',
      'covid',
      'app-10',
      'app-9',
    ]);
  });

  it('does not change the list it is given', () => {
    const copy = [...APPS];
    sortApps(APPS, { key: 'title', direction: 'desc' });
    expect(APPS).toEqual(copy);
  });
});

describe('nextSort', () => {
  it('flips the current column and starts new ones in their natural direction', () => {
    expect(nextSort(DEFAULT_SORT, 'updatedAt')).toEqual({ key: 'updatedAt', direction: 'asc' });
    expect(nextSort(DEFAULT_SORT, 'title')).toEqual({ key: 'title', direction: 'asc' });
    expect(nextSort({ key: 'title', direction: 'asc' }, 'createdAt')).toEqual({
      key: 'createdAt',
      direction: 'desc',
    });
  });
});

describe('parseSort', () => {
  it('reads a saved sort and falls back to the default', () => {
    expect(parseSort(serializeSort({ key: 'title', direction: 'desc' }))).toEqual({
      key: 'title',
      direction: 'desc',
    });
    expect(parseSort(null)).toEqual(DEFAULT_SORT);
    expect(parseSort('size:up')).toEqual(DEFAULT_SORT);
  });
});

describe('relativeTime', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  it('describes how long ago a date was', () => {
    expect(relativeTime('2026-06-15T11:59:30Z', now)).toBe('just now');
    expect(relativeTime('2026-06-15T11:55:00Z', now)).toBe('5 minutes ago');
    expect(relativeTime('2026-06-14T12:00:00Z', now)).toBe('yesterday');
    expect(relativeTime('2026-05-25T12:00:00Z', now)).toBe('3 weeks ago');
    expect(relativeTime('2025-06-15T12:00:00Z', now)).toBe('last year');
  });
});
