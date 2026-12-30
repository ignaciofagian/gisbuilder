import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatValue } from './format';

describe('formatValue with dates', () => {
  const zone = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = 'America/Montevideo';
  });
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it('keeps the day of a date without a time in every time zone', () => {
    expect(formatValue('2024-05-01', { type: 'date' }, 'en')).toBe('May 1, 2024');
    expect(
      formatValue('2024-05-01', { type: 'date', format: { dateStyle: 'short', timeStyle: 'short' } }, 'en'),
    ).toBe('5/1/24');
  });

  it('shows dates with a time in local time', () => {
    expect(formatValue('2024-05-01T01:00:00Z', { type: 'date' }, 'en')).toBe('Apr 30, 2024');
    expect(formatValue(Date.UTC(2024, 4, 1, 12), { type: 'date' }, 'en')).toBe('May 1, 2024');
  });
});
