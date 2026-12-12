import { describe, expect, it } from 'vitest';
import { LayoutThemeRegistry } from './registry';
import { parseLayoutThemeOverride, resolveLayoutTheme } from './resolve-theme';
import { defineLayoutTheme, type LayoutTheme } from './types';

const Empty = () => null;
const theme = (id: LayoutTheme['id']): LayoutTheme =>
  defineLayoutTheme({ id, title: id, panelMode: 'single', component: Empty });

describe('parseLayoutThemeOverride', () => {
  it('returns none without the parameter', () => {
    expect(parseLayoutThemeOverride('')).toEqual({ status: 'none' });
    expect(parseLayoutThemeOverride('?config=other.json')).toEqual({ status: 'none' });
    expect(parseLayoutThemeOverride('?layoutTheme=')).toEqual({ status: 'none' });
  });

  it('accepts known ids, case-insensitively', () => {
    expect(parseLayoutThemeOverride('?layoutTheme=dart')).toEqual({ status: 'valid', id: 'dart' });
    expect(parseLayoutThemeOverride('?config=a.json&layoutTheme=Jewelry-Box')).toEqual({
      status: 'valid',
      id: 'jewelry-box',
    });
  });

  it('reports unknown ids', () => {
    expect(parseLayoutThemeOverride('?layoutTheme=billboard')).toEqual({
      status: 'invalid',
      value: 'billboard',
    });
  });
});

describe('resolveLayoutTheme', () => {
  const registry = new LayoutThemeRegistry()
    .register(theme('foldable'))
    .register(theme('tab'))
    .register(theme('dart'));

  it('uses the configured theme', () => {
    expect(resolveLayoutTheme(registry, 'tab')).toEqual({ theme: registry.get('tab'), warnings: [] });
  });

  it('lets the query parameter override the config', () => {
    expect(resolveLayoutTheme(registry, 'tab', '?layoutTheme=dart').theme.id).toBe('dart');
  });

  it('falls back to the config when the override is invalid or not registered', () => {
    const invalid = resolveLayoutTheme(registry, 'tab', '?layoutTheme=nope');
    expect(invalid.theme.id).toBe('tab');
    expect(invalid.warnings).toHaveLength(1);
    const unregistered = resolveLayoutTheme(registry, 'tab', '?layoutTheme=launchpad');
    expect(unregistered.theme.id).toBe('tab');
    expect(unregistered.warnings[0]).toContain('launchpad');
  });

  it('falls back to the default theme, then to any registered theme', () => {
    expect(resolveLayoutTheme(registry, 'launchpad').theme.id).toBe('foldable');
    const onlyDart = new LayoutThemeRegistry().register(theme('dart'));
    expect(resolveLayoutTheme(onlyDart, 'tab').theme.id).toBe('dart');
    expect(() => resolveLayoutTheme(new LayoutThemeRegistry(), 'tab')).toThrow('No layout theme');
  });
});
