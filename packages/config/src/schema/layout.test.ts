import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT_THEME_ID, LAYOUT_THEME_IDS, LayoutSchema, LayoutThemeIdSchema } from './app.ts';

describe('LayoutSchema', () => {
  it('defaults to the foldable theme with theme-agnostic options', () => {
    expect(LayoutSchema.parse({})).toEqual({
      theme: 'foldable',
      header: true,
      panelWidth: 360,
      dockHeight: 280,
      mapButtons: 'horizontal',
    });
    expect(DEFAULT_LAYOUT_THEME_ID).toBe('foldable');
  });

  it('keeps legacy layouts (without theme) valid', () => {
    const legacy = { header: true, panelSide: 'left', panelWidth: 340 };
    expect(LayoutSchema.parse(legacy)).toEqual({
      ...legacy,
      theme: 'foldable',
      dockHeight: 280,
      mapButtons: 'horizontal',
    });
  });

  it('leaves panelSide undefined so each theme can use its natural side', () => {
    expect(LayoutSchema.parse({ theme: 'tab' }).panelSide).toBeUndefined();
  });

  it('accepts every exported theme id', () => {
    for (const theme of LAYOUT_THEME_IDS) {
      expect(LayoutSchema.parse({ theme }).theme).toBe(theme);
    }
    expect(LAYOUT_THEME_IDS).toEqual(['foldable', 'launchpad', 'jewelry-box', 'tab', 'dart', 'dashboard']);
  });

  it('rejects unknown themes and out-of-range sizes', () => {
    expect(LayoutThemeIdSchema.safeParse('billboard').success).toBe(false);
    expect(LayoutSchema.safeParse({ dockHeight: 50 }).success).toBe(false);
    expect(LayoutSchema.safeParse({ panelWidth: 2000 }).success).toBe(false);
  });
});
