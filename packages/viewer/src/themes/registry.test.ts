import { LAYOUT_THEME_IDS } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { createDefaultLayoutThemeRegistry } from './index';
import { LayoutThemeRegistry } from './registry';
import { defineLayoutTheme } from './types';

const Empty = () => null;

describe('LayoutThemeRegistry', () => {
  it('registers, finds and lists themes', () => {
    const theme = defineLayoutTheme({ id: 'tab', title: 'Tab', panelMode: 'single', component: Empty });
    const registry = new LayoutThemeRegistry().register(theme);
    expect(registry.has('tab')).toBe(true);
    expect(registry.get('tab')).toBe(theme);
    expect(registry.get('dart')).toBeUndefined();
    expect(registry.list()).toEqual([theme]);
  });

  it('rejects duplicated ids', () => {
    const theme = defineLayoutTheme({ id: 'dart', title: 'Dart', panelMode: 'single', component: Empty });
    const registry = new LayoutThemeRegistry().register(theme);
    expect(() => registry.register(theme)).toThrow('already registered');
  });

  it('ships a built-in theme for every id of the config contract', () => {
    const registry = createDefaultLayoutThemeRegistry();
    expect(
      registry
        .list()
        .map((theme) => theme.id)
        .sort(),
    ).toEqual([...LAYOUT_THEME_IDS].sort());
    expect(registry.get('launchpad')?.panelMode).toBe('multiple');
    expect(registry.get('foldable')?.defaultPanelSide).toBe('right');
    for (const theme of registry.list()) expect(theme.wabTheme).toBeTruthy();
  });
});
