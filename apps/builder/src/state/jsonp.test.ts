import { describe, expect, it } from 'vitest';
import { canUseJsonp } from './jsonp';

describe('canUseJsonp', () => {
  it('allows public f=json requests only', () => {
    expect(canUseJsonp(new URL('https://gis.example.com/portal/sharing/rest/content/items/1?f=json'))).toBe(
      true,
    );
    expect(canUseJsonp(new URL('https://gis.example.com/a?f=json&token=secret'))).toBe(false);
    expect(canUseJsonp(new URL('https://gis.example.com/a?f=json&callback=x'))).toBe(false);
    expect(canUseJsonp(new URL('javascript:alert(1)'))).toBe(false);
    expect(canUseJsonp(new URL('https://gis.example.com/style.json'))).toBe(false);
  });
});
