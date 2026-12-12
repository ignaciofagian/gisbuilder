import type { WidgetInstance } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { WidgetRegistry } from './registry';
import { resolveWidgets } from './resolve';

const registry = new WidgetRegistry().register({
  type: 'ruler',
  title: 'Ruler',
  icon: (() => null) as never,
  configSchema: z.object({ unitSystem: z.enum(['metric', 'imperial']) }),
  placements: ['panel'],
  component: () => null,
  versioning: {
    version: 2,
    migrations: { 1: ({ units }) => ({ unitSystem: units === 'english' ? 'imperial' : 'metric' }) },
  },
});

const ruler = (version: number | undefined, config: Record<string, unknown>): WidgetInstance => ({
  id: 'ruler',
  type: 'ruler',
  enabled: true,
  version,
  placement: { type: 'panel', order: 0, openOnStart: false },
  config,
});

describe('resolveWidgets versioning', () => {
  it('upgrades older configs before validating them', () => {
    const [resolved] = resolveWidgets([ruler(undefined, { units: 'english' })], registry);
    expect(resolved).toMatchObject({ status: 'ok', config: { unitSystem: 'imperial' } });
  });

  it('isolates a widget set up with a newer version', () => {
    const [resolved] = resolveWidgets([ruler(3, {})], registry);
    expect(resolved).toMatchObject({ status: 'error' });
    expect(resolved?.status === 'error' && resolved.error).toMatch(/newer version.*version 3/);
  });
});
