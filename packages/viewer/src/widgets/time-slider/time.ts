import type { TimeUnit } from '@ignaciofagian/gisbuilder-config';

/** A time span in epoch milliseconds (UTC). */
export interface TimeExtent {
  start: number;
  end: number;
}

export interface TimeInterval {
  value: number;
  unit: TimeUnit;
}

/** Most steps a slider offers; longer extents are cut at this many steps. */
export const MAX_STEPS = 1000;

const FIXED_MS: Partial<Record<TimeUnit, number>> = {
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 7 * 86_400_000,
};

/** `time` moved forward by `count` intervals. Months and years follow the UTC calendar. */
export function addInterval(time: number, interval: TimeInterval, count = 1): number {
  const fixed = FIXED_MS[interval.unit];
  if (fixed !== undefined) return time + fixed * interval.value * count;
  const date = new Date(time);
  const day = date.getUTCDate();
  // Whole months only; a fraction of a month has no fixed length.
  const months = Math.round(interval.value * count * (interval.unit === 'years' ? 12 : 1));
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  // January 31 plus a month is the last day of February, not March 2 or 3.
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}

/**
 * Step boundaries from the start of `extent` to its end: `[t0, t1, ..., tn]`,
 * where step `i` runs from `ti` to `ti+1`. The last boundary is the end of
 * the extent, so the last step may be shorter.
 */
export function stepBoundaries(extent: TimeExtent, interval: TimeInterval): number[] {
  if (!(extent.end > extent.start)) return [extent.start, extent.start];
  const boundaries = [extent.start];
  for (let index = 1; index <= MAX_STEPS; index += 1) {
    const next = addInterval(extent.start, interval, index);
    if (!(next > boundaries[boundaries.length - 1]!)) break;
    if (next >= extent.end) {
      boundaries.push(extent.end);
      return boundaries;
    }
    boundaries.push(next);
  }
  if (boundaries.length === 1) boundaries.push(extent.end);
  return boundaries;
}

/**
 * `time` moved back to the start of its year, month, day, hour or minute
 * (UTC), so steps fall on round dates: a layer whose first feature is from
 * 1970-01-04 is played in steps starting 1970-01-01. Weeks start on the day.
 */
export function alignToUnit(time: number, unit: TimeUnit): number {
  const date = new Date(time);
  switch (unit) {
    case 'years':
      return Date.UTC(date.getUTCFullYear(), 0, 1);
    case 'months':
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    case 'weeks':
    case 'days':
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    case 'hours':
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours());
    case 'minutes':
      return Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
        date.getUTCHours(),
        date.getUTCMinutes(),
      );
    default:
      return Math.floor(time / 1000) * 1000;
  }
}

/** Candidate step lengths, shortest first, for `autoInterval`. */
const NICE_INTERVALS: readonly TimeInterval[] = [
  { value: 1, unit: 'seconds' },
  { value: 15, unit: 'seconds' },
  { value: 1, unit: 'minutes' },
  { value: 15, unit: 'minutes' },
  { value: 1, unit: 'hours' },
  { value: 6, unit: 'hours' },
  { value: 1, unit: 'days' },
  { value: 1, unit: 'weeks' },
  { value: 1, unit: 'months' },
  { value: 3, unit: 'months' },
  { value: 1, unit: 'years' },
  { value: 5, unit: 'years' },
  { value: 10, unit: 'years' },
  { value: 50, unit: 'years' },
  { value: 100, unit: 'years' },
];

/** A round step length that splits `extent` in about 10 steps (never more than 20). */
export function autoInterval(extent: TimeExtent): TimeInterval {
  const span = Math.max(0, extent.end - extent.start);
  for (const interval of NICE_INTERVALS) {
    if (addInterval(0, interval, 20) >= span) return interval;
  }
  return NICE_INTERVALS[NICE_INTERVALS.length - 1]!;
}

const ESRI_UNITS: Record<string, TimeUnit> = {
  esriTimeUnitsSeconds: 'seconds',
  esriTimeUnitsMinutes: 'minutes',
  esriTimeUnitsHours: 'hours',
  esriTimeUnitsDays: 'days',
  esriTimeUnitsWeeks: 'weeks',
  esriTimeUnitsMonths: 'months',
  esriTimeUnitsYears: 'years',
  esriTimeUnitsDecades: 'years',
  esriTimeUnitsCenturies: 'years',
};

const ESRI_UNIT_FACTOR: Record<string, number> = { esriTimeUnitsDecades: 10, esriTimeUnitsCenturies: 100 };

/** An ArcGIS time interval (`defaultTimeInterval` + `defaultTimeIntervalUnits`), or `undefined` when unknown. */
export function esriInterval(value: unknown, units: unknown): TimeInterval | undefined {
  if (typeof value !== 'number' || !(value > 0) || typeof units !== 'string') return undefined;
  const unit = ESRI_UNITS[units];
  if (!unit) return undefined;
  return { value: value * (ESRI_UNIT_FACTOR[units] ?? 1), unit };
}

/** `2024-05-01 13:00:00`, the timestamp literal of ArcGIS standardized SQL (UTC). */
export function sqlTimestamp(time: number): string {
  return `TIMESTAMP '${new Date(time).toISOString().slice(0, 19).replace('T', ' ')}'`;
}

export interface TimeFields {
  startField: string;
  endField?: string;
}

/**
 * Where clause selecting the features whose time falls in `[from, to)` (or
 * `[from, to]` when `includeEnd`). With an end field, a feature matches when
 * its period overlaps the window.
 */
export function timeWhere(fields: TimeFields, from: number, to: number, includeEnd: boolean): string {
  const before = includeEnd ? '<=' : '<';
  const { startField, endField } = fields;
  if (endField) {
    return `${startField} ${before} ${sqlTimestamp(to)} AND ${endField} >= ${sqlTimestamp(from)}`;
  }
  return `${startField} >= ${sqlTimestamp(from)} AND ${startField} ${before} ${sqlTimestamp(to)}`;
}

/** How much of a date a label shows, from the step length. */
export function labelPrecision(interval: TimeInterval): 'year' | 'month' | 'day' | 'minute' | 'second' {
  switch (interval.unit) {
    case 'years':
      return 'year';
    case 'months':
      return 'month';
    case 'weeks':
    case 'days':
      return 'day';
    case 'hours':
    case 'minutes':
      return 'minute';
    default:
      return 'second';
  }
}

const LABEL_FORMATS: Record<ReturnType<typeof labelPrecision>, Intl.DateTimeFormatOptions> = {
  year: { year: 'numeric' },
  month: { year: 'numeric', month: 'short' },
  day: { dateStyle: 'medium' },
  minute: { dateStyle: 'medium', timeStyle: 'short' },
  second: { dateStyle: 'medium', timeStyle: 'medium' },
};

/** A step boundary for display, in UTC (as the data is stored), as precise as the step length. */
export function formatTime(time: number, interval: TimeInterval, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    ...LABEL_FORMATS[labelPrecision(interval)],
    timeZone: 'UTC',
  }).format(time);
}
