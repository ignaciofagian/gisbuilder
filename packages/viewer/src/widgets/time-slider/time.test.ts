import { describe, expect, it } from 'vitest';
import { combinedExtent, timeFilters, type TimeTarget } from './time-layers';
import {
  addInterval,
  alignToUnit,
  autoInterval,
  esriInterval,
  formatTime,
  stepBoundaries,
  timeWhere,
} from './time';

const utc = (value: string): number => Date.parse(`${value}Z`);

describe('time steps', () => {
  it('adds calendar months and years in UTC', () => {
    expect(addInterval(utc('2024-01-31T00:00:00'), { value: 1, unit: 'months' })).toBe(
      utc('2024-02-29T00:00:00'),
    );
    expect(addInterval(utc('2020-01-01T00:00:00'), { value: 2, unit: 'years' }, 3)).toBe(
      utc('2026-01-01T00:00:00'),
    );
    expect(addInterval(0, { value: 2, unit: 'hours' })).toBe(7_200_000);
  });

  it('splits an extent in steps and ends exactly at its end', () => {
    const boundaries = stepBoundaries(
      { start: utc('2020-01-01T00:00:00'), end: utc('2022-06-01T00:00:00') },
      { value: 1, unit: 'years' },
    );
    expect(boundaries).toEqual([
      utc('2020-01-01T00:00:00'),
      utc('2021-01-01T00:00:00'),
      utc('2022-01-01T00:00:00'),
      utc('2022-06-01T00:00:00'),
    ]);
  });

  it('aligns a start taken from the data to the step unit', () => {
    expect(alignToUnit(utc('1970-01-04T07:30:00'), 'years')).toBe(utc('1970-01-01T00:00:00'));
    expect(alignToUnit(utc('1970-03-04T07:30:00'), 'months')).toBe(utc('1970-03-01T00:00:00'));
    expect(alignToUnit(utc('1970-03-04T07:30:00'), 'days')).toBe(utc('1970-03-04T00:00:00'));
  });

  it('caps the number of steps', () => {
    expect(stepBoundaries({ start: 0, end: 1e12 }, { value: 1, unit: 'seconds' })).toHaveLength(1001);
  });

  it('picks a round interval for about ten steps', () => {
    expect(autoInterval({ start: utc('2000-01-01T00:00:00'), end: utc('2020-01-01T00:00:00') })).toEqual({
      value: 1,
      unit: 'years',
    });
    expect(autoInterval({ start: 0, end: 10 * 86_400_000 })).toEqual({ value: 1, unit: 'days' });
  });

  it('reads ArcGIS default intervals', () => {
    expect(esriInterval(1, 'esriTimeUnitsDecades')).toEqual({ value: 10, unit: 'years' });
    expect(esriInterval(6, 'esriTimeUnitsHours')).toEqual({ value: 6, unit: 'hours' });
    expect(esriInterval(0, 'esriTimeUnitsHours')).toBeUndefined();
    expect(esriInterval(1, 'esriTimeUnitsUnknown')).toBeUndefined();
  });

  it('formats boundaries as precisely as the step', () => {
    expect(formatTime(utc('2024-05-01T00:00:00'), { value: 1, unit: 'years' }, 'en')).toBe('2024');
    expect(formatTime(utc('2024-05-01T00:00:00'), { value: 1, unit: 'months' }, 'en')).toBe('May 2024');
  });
});

describe('time filters', () => {
  it('selects instants inside the window', () => {
    expect(
      timeWhere({ startField: 'FECHA' }, utc('2024-01-01T00:00:00'), utc('2024-02-01T00:00:00'), false),
    ).toBe("FECHA >= TIMESTAMP '2024-01-01 00:00:00' AND FECHA < TIMESTAMP '2024-02-01 00:00:00'");
  });

  it('selects periods that overlap the window', () => {
    expect(timeWhere({ startField: 'DESDE', endField: 'HASTA' }, 0, 1000, true)).toBe(
      "DESDE <= TIMESTAMP '1970-01-01 00:00:01' AND HASTA >= TIMESTAMP '1970-01-01 00:00:00'",
    );
  });

  it('groups sub-layers of a map image layer into one filter', () => {
    const targets: TimeTarget[] = [
      { layerId: 'roads', title: 'Roads', startField: 'T', extent: { start: 0, end: 5 } },
      { layerId: 'census', sublayer: 1, title: 'Census', startField: 'A', extent: { start: -5, end: 2 } },
      { layerId: 'census', sublayer: 3, title: 'Census', startField: 'B' },
    ];
    const filters = timeFilters(targets, 0, 1000, false);
    expect(filters.get('roads')?.where).toContain('T >= ');
    expect(Object.keys(filters.get('census')?.sublayerWhere ?? {})).toEqual(['1', '3']);
    expect(combinedExtent(targets)).toEqual({ start: -5, end: 5 });
  });
});
