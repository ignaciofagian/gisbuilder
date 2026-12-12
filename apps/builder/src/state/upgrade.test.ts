import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { WidgetRegistry } from '@/core/widgets/registry';
import { assertReadableVersion, upgradeDocument } from './upgrade';

const registry = new WidgetRegistry().register({
  type: 'ruler',
  title: 'Ruler',
  icon: (() => null) as never,
  configSchema: z.object({ unitSystem: z.enum(['metric', 'imperial']) }),
  placements: ['panel'],
  component: () => null,
  versioning: {
    version: 2,
    migrations: {
      1: ({ units, ...rest }) => ({ ...rest, unitSystem: units === 'english' ? 'imperial' : 'metric' }),
    },
  },
});

const document = (widgets: AppConfigInput['widgets']): AppConfigInput =>
  ({ schemaVersion: 1, app: { title: 'Test' }, widgets }) as AppConfigInput;

describe('upgradeDocument', () => {
  it('upgrades widget configs to the current version and records it', () => {
    const input = document([
      { id: 'ruler', type: 'ruler', placement: { type: 'panel' }, config: { units: 'english' } },
      { id: 'about', type: 'about', placement: { type: 'panel' }, config: {} },
    ]);
    const output = upgradeDocument(input, registry);
    expect(output.widgets).toEqual([
      {
        id: 'ruler',
        type: 'ruler',
        placement: { type: 'panel' },
        version: 2,
        config: { unitSystem: 'imperial' },
      },
      { id: 'about', type: 'about', placement: { type: 'panel' }, config: {} },
    ]);
  });

  it('returns the same document when nothing changes', () => {
    const input = document([
      {
        id: 'ruler',
        type: 'ruler',
        version: 2,
        placement: { type: 'panel' },
        config: { unitSystem: 'metric' },
      },
    ]);
    expect(upgradeDocument(input, registry)).toBe(input);
  });

  it('leaves configs from a newer widget for validation to report', () => {
    const input = document([
      { id: 'ruler', type: 'ruler', version: 3, placement: { type: 'panel' }, config: {} },
    ]);
    expect(upgradeDocument(input, registry)).toBe(input);
  });
});

describe('assertReadableVersion', () => {
  it('explains that a file from a newer GisBuilder cannot be opened', () => {
    expect(() => assertReadableVersion({ schemaVersion: 99 })).toThrow(/Update GisBuilder/);
    expect(() => assertReadableVersion({ schemaVersion: 1 })).not.toThrow();
  });
});
